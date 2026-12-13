# Money Ledger

A personal money management app. Single file, no build step.

## Features
- **Home** – monthly earning, spending, money left, loan totals, upcoming loan returns
- **Earning** – date, amount, description, person/company
- **Expense** – Micro (type `20+300+40`, total is calculated) and Macro (rent, bills)
- **Loan** – received and given, with approx. return date, overdue tags, mark as returned
- **Project** – per-production costs by category with who paid; split equally or by percentage
- **Tasks** – placeholder, coming soon

## Run
Open `index.html` in a browser, or host it with GitHub Pages:
Settings → Pages → Deploy from branch → `main` / root.

## Data
Sign in with Google (top-right button) to save your data in Firebase Firestore under `users/<uid>/entries`. It syncs across all your devices and works offline.
The first time you sign in, entries already saved in that browser are copied to your account.

Without signing in, data stays in the browser's localStorage on that device only. Clearing browser data deletes it.
Google sign-in needs the page served over http(s), so opening `index.html` as a file uses localStorage only.

### Firebase setup (project `money-ledger-fdda7`)
- Authentication → Sign-in method → enable **Google**
- Authentication → Settings → Authorized domains → add `mish-nayeem.github.io` (`localhost` is allowed by default)
- Firestore Database → create it, then set these Rules:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /users/{uid}/entries/{doc} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

### Run locally
`python3 -m http.server 8000`, then open http://localhost:8000
