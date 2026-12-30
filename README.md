# MediWatch AI: frontend-only version

The complete MediWatch AI website, running entirely in the browser. It needs no server, database, ESP32, MQTT, email or AI service.

**This is a student demonstration with simulated data. Do not enter real patient information or use it for care.**

## Run it on your computer

You need [Node.js](https://nodejs.org) 20.19 or newer.

```bash
npm install
```

```bash
npm run dev
```

Open http://localhost:5173.

## Demonstration accounts

The password for all of them is `Demo@2026`. The buttons on the sign-in page fill in the form.

| Role | ID |
|---|---|
| Doctor | DOC-001, DOC-002 |
| Nurse | NUR-001, NUR-002 |
| Receptionist | REC-001 |
| Administrator | ADM-001 |
| Patient | MW-HSP-(year)-001 to 007 |

Two tabs can hold two roles at once. To show a live alert, sign in as DOC-001 in one tab and NUR-001 in another. As the doctor, open Demo Patient Arun, then **Monitoring limits**, and start a critical test.

## Phones, tablets and large screens

The layout adapts from 280 px phones to wall displays, upright or sideways. On a phone, tables turn into labelled blocks and tabs slide in one row. To keep the website on the home screen, open it in the phone's browser and choose **Add to Home screen**. It still needs an internet connection to open.

## Deploy to Vercel

`vercel.json` already holds the settings: framework Vite, build command `npm run build`, output folder `dist`, and a rule that makes page links work after a refresh. No environment variables are needed.

**With the Vercel command line**, in this folder:

```bash
npx vercel login
```

```bash
npx vercel --prod
```

Accept the suggested settings. The last lines show your website address.

**With GitHub:** put the contents of this folder in a repository, then in Vercel choose **Add New > Project**, import the repository and select **Deploy**. If the folder is inside a larger repository, set **Root Directory** to it.

## How it works

- `src/modules`: the pages, unchanged in design from the full version
- `src/demo`: replaces the server
  - `seed.js` sample data, `monitor.js` simulated readings and alerts, `routes.js` answers to page requests
  - `store.js` keeps the data in this browser, `extract.js` reads uploaded reports, `pdf.js` draws the sample reports
- `src/lib.jsx`: `api()` calls `src/demo`. To use a real server again, this is the file to change.

## Limits

- Data stays in one browser. Another computer or phone starts with its own sample data.
- Role checks here are for demonstration only. They are not security, because everything runs in the visitor's browser.
- Uploaded files are not sent anywhere. They stay in the browser until the data is reset.
- To start again: sign in as ADM-001, open **System status** and choose **Reset demonstration data**.
- "AI trends" are statistics on simulated readings. No AI model is connected.
- A real device can be registered, but it cannot connect to this version.
