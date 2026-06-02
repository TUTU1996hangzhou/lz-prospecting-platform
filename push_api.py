#!/usr/bin/env python3
"""
通过 GitHub API 推送代码到远程仓库
用法: python push_api.py <TOKEN> [BRANCH]
"""
import sys, os, json, base64, hashlib, time
import urllib.request, urllib.error, urllib.parse

TOKEN   = sys.argv[1] if len(sys.argv) > 1 else None
BRANCH  = sys.argv[2] if len(sys.argv) > 2 else "main"
REPO    = "TUTU1996hangzhou/lz-prospecting-platform"
BASE    = r"C:\lz-prospecting\lz-prospecting-platform"
SKIP_EXT = {'.png','.jpg','.jpeg','.gif','.ico','.svg','.woff','.woff2','.ttf','.eot','.mp4','.mp3','.zip','.tar','.gz','.7z','.pdf','.db','.sqlite','.bak','.pyc','.exe','.dll'}
SKIP_DIRS = {'node_modules','.git','dist','data','coverage','.workbuddy','scripts/__pycache__'}

def api(method, url, data=None, retries=3):
    headers = {
        'Authorization': f'Bearer {TOKEN}',
        'Accept': 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        'Content-Type': 'application/json',
    }
    if data is not None:
        body = json.dumps(data).encode('utf-8')
    else:
        body = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(f'https://api.github.com{url}', data=body, headers=headers, method=method)
            resp = urllib.request.urlopen(req, timeout=60)
            return json.loads(resp.read())
        except urllib.error.HTTPError as e:
            err = json.loads(e.read())
            if e.code == 409 and attempt < retries - 1:
                print(f'  [409 retry {attempt+1}]')
                time.sleep(2)
                continue
            print(f'  [HTTP {e.code}] {err.get("message","")}')
            if 'errors' in err:
                for er in err['errors']:
                    print(f'    - {er}')
            raise
        except Exception as e:
            print(f'  [ERROR attempt {attempt+1}] {e}')
            if attempt < retries - 1:
                time.sleep(2)
                continue
            raise

def get_all_files(base, prefix=''):
    files = []
    for name in os.listdir(base):
        full = os.path.join(base, name)
        rel  = (prefix + '/' + name) if prefix else name
        if os.path.isdir(full):
            if name in SKIP_DIRS or name.startswith('.'):
                continue
            files.extend(get_all_files(full, rel))
        else:
            ext = os.path.splitext(name)[1].lower()
            if ext in SKIP_EXT or name.endswith('.md5') or name.endswith('.log'):
                continue
            files.append((rel, full))
    return files

def get_file_content(path):
    with open(path, 'rb') as f:
        raw = f.read()
    # Try UTF-8, fallback to base64
    try:
        text = raw.decode('utf-8')
        return {'content': text, 'encoding': 'utf-8'}
    except:
        b64 = base64.b64encode(raw).decode('ascii')
        return {'content': b64, 'encoding': 'base64'}

def main():
    if not TOKEN:
        print('用法: python push_api.py <GITHUB_TOKEN> [branch]')
        sys.exit(1)

    print(f'=== 推送 {REPO} @{BRANCH} ===')
    
    # 1. 获取当前分支最新commit
    print('[1/6] 获取当前分支状态...')
    ref_data = api('GET', f'/repos/{REPO}/git/ref/heads/{BRANCH}')
    base_commit_sha = ref_data['object']['sha']
    print(f'  当前commit: {base_commit_sha[:7]}')

    # 2. 获取base commit的tree
    print('[2/6] 获取基础tree...')
    commit_data = api('GET', f'/repos/{REPO}/git/commits/{base_commit_sha}')
    base_tree_sha = commit_data['tree']['sha']
    print(f'  基础tree: {base_tree_sha[:7]}')

    # 3. 收集所有文件
    print('[3/6] 扫描本地文件...')
    all_files = get_all_files(BASE)
    print(f'  找到 {len(all_files)} 个文件（跳过二进制和大文件）')

    # 4. 创建blobs（分批，每批20个）
    print('[4/6] 创建blobs...')
    blob_shas = {}
    batch_size = 20
    for i in range(0, len(all_files), batch_size):
        batch = all_files[i:i+batch_size]
        print(f'  批次 {i//batch_size + 1}/{(len(all_files)+batch_size-1)//batch_size} ({len(batch)} files)...')
        for rel_path, full_path in batch:
            print(f'    {rel_path}...', end='', flush=True)
            try:
                content_data = get_file_content(full_path)
                blob = api('POST', f'/repos/{REPO}/git/blobs', {
                    'content': content_data['content'],
                    'encoding': content_data['encoding'],
                })
                blob_shas[rel_path] = blob['sha']
                print(f' OK ({blob["sha"][:7]})')
            except Exception as e:
                print(f' SKIP: {e}')
                print(f'  ⚠ 跳过 {rel_path}: {e}')
    print(f'  创建 {len(blob_shas)} 个blobs')

    # 5. 创建新tree
    print('[5/6] 创建新tree...')
    tree_items = [{'path': p, 'mode': '100644', 'type': 'blob', 'sha': s} for p, s in blob_shas.items()]
    # 分批创建tree（GitHub限制每个tree最多100个item）
    new_tree_sha = base_tree_sha
    for i in range(0, len(tree_items), 100):
        chunk = tree_items[i:i+100]
        tree_data = api('POST', f'/repos/{REPO}/git/trees', {
            'base_tree': new_tree_sha,
            'tree': chunk,
        })
        new_tree_sha = tree_data['sha']
        print(f'  tree chunk {i//100 + 1}: {len(chunk)} items -> {new_tree_sha[:7]}')
    print(f'  新tree: {new_tree_sha[:7]}')

    # 6. 创建commit
    print('[6/6] 创建commit...')
    commit_msg = 'feat: 新增数据库自动备份与过期清理方案\n\n- 新增 scripts/Backup-Database.ps1 核心备份脚本（PowerShell）\n- 新增 scripts/Set-BackupPassword.ps1 密码加密工具\n- 新增 scripts/Backup-Database.bat 备用批处理脚本\n- 新增 scripts/部署文档.md 完整部署手册\n- 配置 WorkBuddy 自动化任务（每日北京时间01:00执行）\n- 备份策略：SQLite热备、MD5校验、60天保留、自动清理'
    new_commit = api('POST', f'/repos/{REPO}/git/commits', {
        'message': commit_msg,
        'tree': new_tree_sha,
        'parents': [base_commit_sha],
    })
    new_commit_sha = new_commit['sha']
    print(f'  新commit: {new_commit_sha[:7]}')

    # 7. 更新ref
    print('更新分支引用...')
    api('PATCH', f'/repos/{REPO}/git/refs/heads/{BRANCH}', {
        'sha': new_commit_sha,
        'force': False,
    })
    print(f'✅ 推送成功! {REPO}/tree/{BRANCH}  commit:{new_commit_sha[:7]}')

if __name__ == '__main__':
    main()
