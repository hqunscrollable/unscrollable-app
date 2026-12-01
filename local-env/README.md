# Local UNS environment

A copy of the whole app on this computer, with fake LinkedIn, fake Google, a catcher for emails and Discord alerts, and seeded data for every feature. Nothing leaves the computer.

    node local-env/start.mjs           start (keeps the data from last time)
    node local-env/start.mjs --fresh   wipe the data and seed it again
    node local-env/start.mjs --site    also start the launch site (about 400 MB more memory)
    node local-env/stop.mjs            stop everything it started
    node local-env/api-sweep.mjs       check every API route as every kind of visitor (set UNS_BASE=http://localhost:8860)

Data and logs: E:\uns-local-env (not synced to Google Drive). Links, accounts and ids: E:\uns-local-env\LOCAL_ENV.md after the first start.
Ports: app 8860, fake LinkedIn 8861, fake Google 8862, launch site 8863, catcher 8864 (tests use other ports and do not clash).
For test agents: AGENT_GUIDE.md.

Needs about 1 GB of free memory for the app and the fakes. The repo's own tests (npm test) use their own throw-away database and are not affected.
