# Moola Event — Event Operations Engineering Samples

Selected original TypeScript domain modules from an event operations platform. The private application covers event planning, proposals, customers, suppliers and invitations. This edition demonstrates independent, testable business logic rather than the complete commercial application.

| Module | Engineering focus |
| --- | --- |
| booking | Appointment availability, exceptions and overlap detection |
| appointment-time | Timezone-aware presentation and local calendar dates |
| proposal-items | Bounded normalization, line-item totals and public field allowlisting |
| ics | Calendar export with escaped text and UTF-8-aware line folding |

## Run locally

Node.js 22+.

```sh
cd web
npm install
npm run typecheck
npm test
```

No runtime service, database or API credentials are required. Tests use illustrative data; live integrations, firm-specific demo data, media, deployment settings and original Git history are excluded. Timezone handling and calendar formatting are engineering samples, not certified interoperability.

Source is available for portfolio review; no open-source license is granted.

[Mahir Serdar](https://github.com/mahir-serdar) · [Nivora Cloud](https://github.com/Nivora-Cloud)
