# Evidence Index — local archive reconciliation

Inventory of `E:\Dashboard-GS\.freepi`, reconciled against `main` (`c253ad1`).
Collected 2026-12-31 with: `gh pr list --state merged`, `sha256sum`,
`stat -c%s`, `find .freepi -type f | wc -l`, `du -sh`, `grep -cE`.

The archive is outside this repository's working tree and is **not** published.
This file is the index only.

## Working-tree boundary (verified)

```
git rev-parse --show-toplevel   ->  E:/Dashboard-GS/Dashboard-GS/pwa
cd /e/Dashboard-GS/.freepi && pwd -> E:/Dashboard-GS/.freepi
```

The archive sits at `E:/Dashboard-GS/.freepi`, **outside this repository's
working tree**, so it is not tracked by Git and the `.gitignore` rule cannot
apply to it. This is a working-tree boundary statement, not a claim about any
other repository or parent directory.

## 0. Reading conventions

- **Verified facts** — measured from the file system or the GitHub API; the
  command is given alongside.
- **Recommendations** — proposed actions that were *not* carried out.
- **Pending decisions** — items with no owner decision.

## 1. Verified facts — archive as a whole

| Metric | Value | Command |
| --- | --- | --- |
| Files | 2,822 | `find .freepi -type f \| wc -l` |
| Size | 157 MB | `du -sh` |
| Top-level files | 54 | `find .freepi -maxdepth 1 -type f \| wc -l` |
| Top-level by extension | 21 `.md`, 11 `.json`, 10 `.mjs`, 9 `.ps1`, 2 `.txt`, 1 `.out` | `find … \| sed 's/.*\.//' \| sort \| uniq -c` |
| `edge-profile/` | 157 MB, 473 images under `Default/` | `du -sh edge-profile` |
| `screenshots/` | 5 PNG, 99,890 bytes (97.5 KiB); `du -sh` reports 116K due to block allocation | `stat -c '%s' screenshots/*.png` |
| `downloads/` | 4 KB | `du -sh downloads` |

## 2. Verified facts — excluded from the repository

| Item | Reason |
| --- | --- |
| `edge-profile/` | Browser profile: cookies, localStorage, session tokens, history. **Must never be committed.** |
| `keys.mjs` | A local operational script — a CDP helper that reads IndexedDB keys. **Not approved for publication.** Targeted greps for three token patterns returned 0 matches, but a zero count is not proof that a file carries no sensitive information; it only means those patterns were absent. |
| `*.ps1` (9 files) | Local Windows operational scripts. The repository already ships `scripts/generate-icons.mjs` and `qa/qa.mjs`. |
| `gh_*.json` (8 files) | GitHub API snapshots taken 2026-12-31 10:53. Outdated; GitHub is the source of truth. |

## 3. Verified facts — screenshots (1440×900 PNG, `sha256sum`)

| File | Bytes | SHA-256 | Status |
| --- | ---: | --- | --- |
| `pwa-preview-overview-648da1.png` | 6,524 | `64034250012b2ee1298a40e94868741cafa8749f26f96e418d868dc09f3f27d1` | OBSOLETE — duplicate |
| `pwa-preview-overview-2-282c73.png` | 6,524 | `64034250012b2ee1298a40e94868741cafa8749f26f96e418d868dc09f3f27d1` | OBSOLETE |
| `pwa-preview-overview-3-36ca0f.png` | 29,414 | `30e5913ae079d55f6caf9445e24a646fc3871af7f2119a2eb55648b32182adbd` | OBSOLETE |
| `pwa-main-with-csp-6db2c2.png` | 28,714 | `6244d3263f947ec0526dd8c2d610fadf183f5c6652a4779e4594fdc1d4e7177e` | OBSOLETE — duplicate |
| `pwa-main-with-csp-2-bfce8e.png` | 28,714 | `6244d3263f947ec0526dd8c2d610fadf183f5c6652a4779e4594fdc1d4e7177e` | OBSOLETE |

Five 1440×900 PNG files, 99,890 bytes in total (97.5 KiB). Dimensions are read
from the PNG IHDR chunk (bytes 16–23); `du -sh` shows 116K because the file
system allocates in blocks, not because the files are larger.

- Duplicates confirmed by checksum: 5 files → 3 unique images.
- OBSOLETE: the captures show 6 tabs; `main` renders 8 (AI News from PR #9 and
  Reports from PR #24 are missing). They do not describe current behaviour.
- No screenshot is used to claim that any feature works, and none is published.

## 4. Verified facts — documentation consolidated

The archive holds 21 markdown files, including six revisions of the PR #12 body
(`pr12`, `pr12b`, `pr12body`, `pr12body2`, `pr12-patched-body`,
`pr12-body-final`).

That history is recorded in `docs/CHANGELOG.md`, merged into `main` with PR #28
(`771adab`).

## 5. Verified facts — reconciliation with `main`

| Record | State |
| --- | --- |
| AUD-12, C-1…C-4, I5, F-SEC-2, F-ARCH-1, D-1…D-3, G-5, G-6 | closed — `docs/AUDIT_REGISTER.md` |
| G-1 … G-4 | `UNDEFINED IN REPO` — external research |
| `v1.0-rc` | tagged at `0e58a68`, the merge commit of #23; #24 and #26 landed after it |
| Merged pull requests | 25 at collection time (#1 … #26 without #25); 27 after #28 and #27 merged |
| `main` at collection time | `c253ad1` |
| `main` after the merge | `90fd333` (merge of #27) |

## 6. Recommendations (not carried out)

1. **Backup** — the SHA-256 values are a historical reference only; the files
   exist solely in the local archive. Store an encrypted copy of
   `E:\Dashboard-GS\.freepi` outside Git before any machine clean-up. No backup
   was created by this change.
2. **Rename `keys.mjs`** to `inspect-idb-keys.mjs` locally. The file was not renamed.
3. **`.gitignore` is documentation, not a boundary** — the archive is outside
   the working tree of this repository, so a `.freepi/` rule has no effect on
   it and is recorded only for future layouts.
4. Every new evidence entry records: absolute source path, size, SHA-256, and
   the PR or finding it supports.

## 7. Pending decisions

| Item | Question |
| --- | --- |
| Current visual evidence | Deferred to Phase 3 (Playwright E2E) |
| Archive retention | No retention policy agreed for `.freepi` |
| Unmerged work | Any pull request merged after `c253ad1` is added here and to `docs/CHANGELOG.md` only after its number, state and merge commit are verified on GitHub |

## 8. Verified facts — merged pull requests (merge commit, mergedAt)

27 merged pull requests (#1 … #28 without #25).

| PR | merge commit | mergedAt |
| --- | --- | --- |
| #1 | b8e4308acbbf07cd2b0e81eb7eb40f73b2d2a755 | 2026-12-18T01:43:36Z |
| #2 | 9f79cdd46ef7d5b23ad4b1de9d50b2a91fa47f68 | 2026-12-31T15:49:11Z |
| #3 | 8e18e6c5e851c0e2826d9e82de0fea9e5b78ec8c | 2026-12-31T10:02:45Z |
| #4 | fa0194ed86339a040d47b70e50a6402200fd5808 | 2026-12-31T10:54:42Z |
| #5 | a8064eef99a5524f755a6e4eea6b83811454bfc1 | 2026-12-31T10:55:30Z |
| #6 | 653ffb214dc2ebec282125289ffa43ccf129915c | 2026-12-31T11:02:45Z |
| #7 | 1201547b34f3f3a3504d103804e997d4541c8189 | 2026-12-31T11:06:05Z |
| #8 | 4b64cbe00abf8aa7dd094e7359df7e7ffcdae594 | 2026-12-31T11:18:39Z |
| #9 | 62d4a0b198fa49c519d6aad6411be4b32383c9f7 | 2026-12-31T11:27:27Z |
| #10 | 2e361250c1d2d0e4fb39ba26ed796552be8e9b3a | 2026-12-31T11:57:10Z |
| #11 | 25b6ca8a2a149f3650a73a98446421dc6b8d86cf | 2026-12-31T12:24:41Z |
| #12 | 63e034f1ddd5874958cfbfe6c620e3ccadc36d23 | 2026-12-31T14:07:35Z |
| #13 | 1a95f271e194e22ccd24720b434d9cc5f077fc2b | 2026-12-31T14:53:01Z |
| #14 | 26f722c586cdb63ad0a513456fd7b42890d79b8d | 2026-12-31T14:56:35Z |
| #15 | ed5047b138757aa6f08b9b2a154059a7d4e67181 | 2026-12-31T15:00:48Z |
| #16 | 47892fd8d9e616d9320dd56f868af51feb73d777 | 2026-12-31T15:07:29Z |
| #17 | d276795b1bdb94db7c6f8b790e508a5c10fa348d | 2026-12-31T15:31:19Z |
| #18 | 40a700c9616cfe8e5786a86e4b4b2572b089a531 | 2026-12-31T15:34:14Z |
| #19 | b90c73e2c2d6f2ad458a5769213f7c91f81860ee | 2026-12-31T15:36:34Z |
| #20 | 45e788ad2f9a47ce272857bc5bb8d3caa8c6d8c5 | 2026-12-31T15:37:45Z |
| #21 | e353b7f49a1d8aece8c0c3ae7654554d1b3dfba1 | 2026-12-31T15:39:47Z |
| #22 | 13b817459e6c466921007bc673cae491de324558 | 2026-12-31T15:44:01Z |
| #23 | 0e58a688c499fe77f8c7f1c0a91062c3dd75bdcc | 2026-12-31T15:52:23Z |
| #24 | 232f2d3e075e9e8b534909ee638ed6f8b13a04b1 | 2026-12-31T16:09:25Z |
| #26 | c253ad1218c0bec0f2bddcb70613d892d395a89f | 2026-12-31T16:30:53Z |
| #27 | 90fd3333469cb86dc2870255cc7ecac1389d77f7 | 2026-12-31T17:17:06Z |
| #28 | 771adab9fbffefad5428c4947a017013bece9c53 | 2026-12-31T17:13:32Z |

#25 was closed without merge (`merged = false`) and is not part of this table.

## 9. Reproducible commands

Every figure in this file can be regenerated with the commands below.
Start each block from the directory named in its first line.

### Working-tree boundary

```sh
cd E:/Dashboard-GS/Dashboard-GS/pwa
git rev-parse --show-toplevel       # E:/Dashboard-GS/Dashboard-GS/pwa
cd E:/Dashboard-GS/.freepi && pwd   # E:/Dashboard-GS/.freepi
```

### Archive inventory  (run inside the archive: `cd E:/Dashboard-GS/.freepi`)

```sh
find . -type f | wc -l                                    # 2822
find . -maxdepth 1 -type f | wc -l                        # 54
find . -maxdepth 1 -type f | sed 's/.*\.//' | sort | uniq -c
du -sh edge-profile downloads screenshots                 # 157M / 4.0K / 116K
```

### File sizes and checksums  (run inside `screenshots/`)

```sh
stat -c '%s %n' *.png
stat -c '%s' *.png | awk '{sum += $1} END {print sum " bytes"}'   # 99890 bytes
sha256sum *.png
```

### PNG dimensions — filtered, signature- and IHDR-checked  (inside `screenshots/`)

```sh
node -e "
const fs=require('fs');
const SIG=Buffer.from([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a]);
for (const f of fs.readdirSync('.').filter(f=>f.toLowerCase().endsWith('.png')).sort()) {
  const b=fs.readFileSync(f);
  // 1) a complete IHDR: 8 signature + 4 length + 4 type + 13 data + 4 CRC = 33 bytes
  // 2) the 8-byte PNG signature
  const okSig = b.length >= 33 && b.subarray(0,8).equals(SIG);
  // 3) first chunk is IHDR  4) its length field is 13
  const okIhdr = okSig && b.subarray(12,16).toString('ascii') === 'IHDR' && b.readUInt32BE(8) === 13;
  console.log(f, okIhdr ? b.readUInt32BE(16)+'x'+b.readUInt32BE(20) : 'INVALID PNG STRUCTURE');
}"
# every file: 1440x900
```

### GitHub pull request metadata

```sh
gh pr list --repo grfzx0-star/Dashboard-GS --state merged --limit 60 \
  --json number,mergedAt,mergeCommit --jq 'length'                # 25

gh pr list --repo grfzx0-star/Dashboard-GS --state merged --limit 60 \
  --json number,mergedAt,mergeCommit \
  --jq '.[] | [.number, .mergeCommit.oid, .mergedAt] | @tsv' | sort -n -k1,1
# 1 ... 24, 26   (no #25)

gh release view v1.0-rc --repo grfzx0-star/Dashboard-GS \
  --json tagName,isPrerelease,targetCommitish

gh pr view 25 --repo grfzx0-star/Dashboard-GS \
  --json state,mergedAt,mergeCommit
# {"state":"CLOSED","mergedAt":null,"mergeCommit":null}
```
