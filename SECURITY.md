# Security and privacy

Support Buddy is a single-store demo. Use synthetic messages and orders, keep the web port on loopback and keep the database, API and Qdrant ports private. The open demo gives anyone who reaches it the ability to read all tickets and decide refunds.

## Before publishing

1. Review the candidate paths with `git status --short --untracked-files=all`. Keep local configuration, keys, database files, backups, logs, screenshots of private chats and customer exports out of Git. Publish from Git instead of uploading the working directory.
2. Check `git var GIT_AUTHOR_IDENT` and `git var GIT_COMMITTER_IDENT` locally. Commits include both names and email addresses. To keep a personal email private, copy your GitHub no-reply address from your account settings and use `git config --local user.email "YOUR_GITHUB_NOREPLY_ADDRESS"` before committing.
3. Stage only the intended files. Inspect `git diff --cached --stat` and `git diff --cached` locally. Open each image and check its metadata. Look for personal information, chat links, browser chrome and private policy text.
4. Run the following from the repository root with Bash, Git and uv installed.

   ```sh
   bash scripts/check-publication.sh
   ```

   The script checks the full Git index against repository ignore rules, then scans a temporary copy with `detect-secrets`. The first run may download the scanner. Credential verification over the network is disabled. A clean result still needs human review, especially for customer data and binary files.
5. For a repository with previous commits, review the history of every branch and tag you intend to push. The script checks the proposed snapshot only. An ignored file can still exist in older commits.

## What leaves the machine

| Action | Data flow |
| --- | --- |
| Run the local demo | The browser calls the local API. Drafts use local order data and policy retrieval. No model API key is needed. |
| Enable Claude and request assistance | The provider receives the customer's first name, up to 20 message texts, successful exchanges from the last four runs, the operator's question and the submission flag. The question can contain a refund reason. |
| Use tools during a live run | Tool results can include the order number, product, amount, delivery age, order and refund status, and policy passages. The order lookup omits the shipping address. Free text can still contain addresses or other sensitive information. |
| Share a protected chat link | Anyone with the link can read the ticket's public messages, order details including the address and refund status, and send messages as that customer for one hour. Keep the entire URL private. |

## Local storage and access

- PostgreSQL or SQLite stores messages, orders, addresses, refund reasons and decisions, copilot questions, generated replies, sources and run metrics. These records persist until removed. Qdrant stores policy text and vectors. Treat volumes, local databases and backups as private.
- Workspace keys are shared by role. Both roles can read all conversations and runs. The browser stores the workspace key in tab session storage and sends it in the authorization header. Sign out before sharing a device.
- A protected chat link includes a token in the URL fragment. The browser sends it in the `X-Chat-Token` header. The database stores its digest and expiry. Keep links out of browser screenshots, tickets and logs.
- API responses request `Cache-Control: no-store`. Keep request bodies, authorization headers, shell output and full Compose configuration out of public bug reports. Never put credentials into frontend variables or public assets.
- Removing all keys while `DEMO_MODE=true` opens the entire existing database. Use a separate Compose project and fresh volumes for demonstrations. See [configuration](README.md#configuration).

## If data was exposed

Stop sharing the affected files or service. Revoke exposed provider credentials and replace affected workspace keys. For a disclosed chat link, restrict access to the service until the grant is invalidated or expires. Changing workspace keys alone does not invalidate chat links.

Remove sensitive files from the proposed commit and check earlier commits before pushing. If the data was already published, coordinate cleanup with repository owners and anyone holding copies. Report issues privately to the maintainer with a synthetic reproduction. Omit actual credentials and customer records.
