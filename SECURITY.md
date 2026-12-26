# Security

Please report security problems privately, with [this form](https://github.com/lameen-k/screen-mapper/security/advisories/new), not in a public issue. Say what someone could do and how to reproduce it. This is a small project, so allow a few days for an answer.

Fixes go into the latest release only.

## What to expect from Screen Mapper

- It listens only on your own computer (`127.0.0.1`) and refuses requests that come from other websites. Other programs on the same computer can use it without a password.
- To listen on any other address it needs a token. Everyone with the token can see and change everything. It does not encrypt traffic itself, so put it behind HTTPS.
- Maps and screenshots stay in its data folder. It never sends them anywhere. The only request it makes by itself asks GitHub, once a day, whether there is a new version.
