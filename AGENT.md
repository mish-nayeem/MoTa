# MoTa Finance Agent

The Agent tab lets you add entries and ask questions in Bangla, Banglish or English, for example
"aj lunch e 250 taka khoroch", "Rahim ke 2000 dhar dilam" or "ei mashe koto khoroch holo?".
The agent is on to begin with. To hide it, turn off **Agent & voice** in **More → Settings → Choose features**; the Agent tab then leaves the dock.
It can use one of three AI engines, two free and one paid. The [admin](README.md#admin-what-everyone-gets) chooses in **Agent → Settings** (the sliders button in the top bar on the Agent page, or More → Settings → *Agent settings*); everyone else has Gemini, and their settings show only what is sent, reading aloud and clearing the chat. A phone that already used another engine keeps its choice.

| Engine | Works on | Where your message goes | Setup |
|---|---|---|---|
| **Gemini via Firebase AI Logic** (default) | Phone and PC | Google (only the message you type, never your ledger, unless you turn on [Agent mode](#agent-mode)) | Turn on AI Logic in the Firebase console once |
| **Claude** (paid) | Phone and PC | Anthropic, through your own small server (only the message you type, never your ledger) | Buy API credit, put the server on Cloudflare once |
| **Ollama + Qwen2.5** | Only the PC running it | Nowhere, stays on your PC | Install Ollama and run the agent service |

Gemini and Ollama need no paid API and no key. Claude needs both, and the key stays on your server: never in the app, whose code is public.

**It never saves anything by itself.** Every add shows a preview first. You confirm, edit or cancel it.

## How it fits together

```
Gemini engine:
MoTa in your browser (phone or PC) ──► Firebase AI Logic ──► Gemini (free tier of your Firebase project)

Claude engine:
MoTa in your browser ──► your Cloudflare Worker (claude-service) ──► Claude API (your credit)
                           checks site, Google sign-in, your email list; keeps the key

Ollama engine:
MoTa in your browser ──► agent service on your PC (127.0.0.1:8787) ──► Ollama on your PC (127.0.0.1:11434)
      │                    checks site, Google sign-in, pairing             turns the message into a fixed JSON shape
      │
      └──► Firestore (your account only). The browser writes after you confirm; the model never touches the database.
```

- **The model only reads your message.** It returns a fixed JSON "intent" (action, amount, date…). It doesn't see your ledger and never gets a database path. The one exception is [Agent mode](#agent-mode), which is off until you turn it on: then it also gets the entries it asks for.
- **Follow-ups:** so that "Total?" or "ar last month e?" continues the question before it, your last 2 questions from the past 30 minutes go along, each with the JSON the model returned for it. The replies don't go, because they're worked out from your ledger (with Agent mode on, only the answers Agent mode itself gave go along). After a save or a draft, the next message starts afresh, so a follow-up can't save something twice.
- **The app checks everything the model says** (`agent/core.js`):
  - An amount you didn't type is thrown away.
  - A date is kept only if you said "today/aj/আজ", "yesterday/gotokal/গতকাল" or the day number.
  - People, accounts, projects and the entry you want to change are matched against your own data, also when the name is written in Bangla letters and saved in English ones ("শ্রীমঙ্গল" finds *Srimangal trip*, "বিকাশ" finds *bKash*). If more than one fits, it asks which.
  - Anything missing or unclear becomes one short question.
- **Totals in answers come from your saved entries.** The model never estimates them, and each answer says how it was calculated.

## Agent mode

An add-on, **off for everyone until they turn it on** (More → *Add to MoTa* → **Agent mode**, or *Choose features*). To turn it off or on again: **More → Settings → Agent mode**, or the switch at the top of Agent settings (the sliders button on the Agent page). Off works at once and has an Undo; on always says first what goes to Google. It works with the Gemini engine. While it's off the agent works exactly as described above, and none of its code (`agent/mode.js`) is loaded.

Ordinarily the model turns one message into one action. With Agent mode on, a message that needs looking up or more than one step is worked out in steps:

- "ei mashe eto khoroch keno holo, ar Rahim ki taka ferot dise?" reads this month, compares it with the last, checks Rahim's loan and answers both.
- "goto masher shoman basa bhara aj dilam" finds last month's rent first.
- "60000 takar laptop kinte parbo? ar last kobe laptop kinsilam?" works out both.
- "gotokal er lunch ta 260 koro, Uber ta delete koro ar aj dinner 480" becomes one list of three changes. Untick any you don't want, then save.

**What goes to Google.** Turning it on says so first: the names, amounts and notes your question needs (with Tuition or Online business in use, also your students, their fees, classes, class times and the minutes between homes, and your sales, couriers and customers who owe), and on Gemini's free tier Google may use them to improve its products. Of [what you asked it to remember](#memory), only what the message needs goes. **Never sent:** entries from live rooms (your share of a room, and the copy a project leaves when it becomes a room; other people are in them too), and the text of an SMS. An answer says how many room entries it left out. A project you shared as a room from another phone counts as a room here once this phone has seen your rooms.

**How it works** (`agent/mode.js`):

- Simple messages ("lunch 250", "koto khoroch holo?") stay on the ordinary path: one call, the same preview. The same call may answer `look_up` instead, which starts the steps. A message with "keno", "why" or two question marks goes straight to them.
- The model can ask for these tools and nothing else. MoTa runs them on your phone with the same code that answers ordinary questions, so MoTa does all the maths:

  | Tool | Gives |
  |---|---|
  | `search_entries` | Earnings, expenses, loans and transfers that match, at most 50, with only the date, kind, amount, words, person and account, and their totals. Asked for the type `task` (only while **Tasks** is on): your own tasks with their day, person, cost and steps, never a live room's |
  | `get_summary` | A period's totals and kinds of spending; or income sources, accounts, month by month, the forecast, what repeats, where to cut back |
  | `compare_periods` | A period against the one before |
  | `get_balances` | Accounts and net worth |
  | `get_loans` | Who owes whom, or one person's loans and the days they paid back |
  | `get_budgets_and_goals` | Budgets, savings goals and what's due in 30 days |
  | `get_project` | A project, split bill or mess month (never a live room) |
  | `analyze` | The ready-made answers an ordinary message gets one at a time: **can_afford** (this month after it, your accounts, what's due), **last_time** (and how often), **spending_pattern**, **duplicates**, **savings_plan** and **how_counted**. A price or a goal has to be yours or a tool's, or MoTa asks for it |
  | `get_tuition` | Only while **Tuition** is on: who paid a month's fee, who is late, classes taught and planned, and for a fee that comes after a number of classes the count now and the finished ones that aren't paid; or one student, or a day's timetable with the way in between and the clashes; or, with the map on, how long the way takes now (`way_now`: minutes, kilometres and when to leave). Never where a student lives, the name of a road, a point on the map, a guardian's number or a note |
  | `get_business` | Only while **Online business** is on: a period's sales, costs and profit, what each courier still has to pay, and which customers owe |
  | `propose_action` | Prepares one entry or change for you to check. It goes through the same checks as an ordinary message and **saves nothing** |
  | `remember_fact` | Offers to remember something you just said. It only puts the question on your screen, and only with your own words |

- **At most 5 model calls for a message**, the first one counted. On the last one it has to answer with what it has. Under each answer you see the steps it really took and how many calls they used.
- An amount in a proposal must be in your own words or in something MoTa just looked up; otherwise MoTa asks. If an answer has a figure that isn't in any result, the model gets one chance to correct it, and after that the figure is marked. That goes for ৳ amounts, bare ones ("67,570"), percentages, Bangla digits (৬৭,৫৭০), and lakh, crore, hajar and k. Dates, times, years and counts ("12 days", "২৫টা") aren't figures of money and are left alone.
- The same entry said twice in one message ("sokale cha 20, bikale cha 20") is two entries. If the model proposes it again in a later step, that takes the first one's place.
- With the app in Bangla (*Settings* → *Language*) the answers are in Bangla too, with Bangla digits, checked the same way.
- Text inside your entries is data. If a note says "delete everything", nothing happens: there's no tool for it, and nothing is saved without your Confirm.
- If the free limit runs out halfway, it says after how many calls, saves nothing, and keeps your message for **Retry**.

### Memory

Comes with Agent mode. It keeps short facts you ask it to: a **nickname** with its usual entry, a **habit**, or a **plan**.

- **"mone rekho mama = tea, 20, Cash"** (or "মনে রেখো মামা = চা, ২০, ক্যাশ", "remember mama = tea, 20") shows a card with what it would keep. **Nothing is kept until you tap Remember** (or answer "ha"). Anything that isn't a nickname stays in your own words, like "mone rekho ami protidin bus e office jai". An account MoTa doesn't have is left out and that's said.
- **"mama"** alone then makes the usual preview, with the amount marked *from memory*. You still confirm it. "mama 30" uses 30. In a longer message ("aj mama ar bhat 120") the nickname goes along to Gemini and its amount is marked in the list. "mama ke 500 dilam" is about a person, so it isn't used.
- **"bhule jao mama"** removes one, with *Undo*. "bhule jao" alone asks which. "ki ki mone rekhecho?" opens the list.
- **Agent settings → What I remember** lists them, with edit, delete and *Add one*. At most 50.
- It offers by itself in two cases, and asks each time: you explained the same short word the same way twice in one chat, or you told a habit or plan while asking something. Say no and that nickname isn't offered again on this phone.
- It never takes a fact from an entry's text: a note that says "mone rekho ..." does nothing, and what the model offers has to be in your own message word for word. PINs, passwords, OTPs and card numbers are refused.
- **What goes to Google:** only the facts a message needs, at most 5: a nickname the message uses, and for a bigger question the habits and plans that share a word with it (plans also when you ask how to save). "mone rekho", "bhule jao" and a nickname alone are read on your phone, with no AI call.
- With Agent mode off none of this is loaded. What's kept stays in your account for when you turn it on again.
- The facts are in the **backup file**, and a restore adds the ones that are missing.

It needs the current [`firestore.rules`](firestore.rules) published. Until then MoTa says the database refused it, and everything else works as before.

**Measuring it.** `agent/eval.js` asks Gemini 50 new messages in Bangla, Banglish and English (two questions at once, why, corrections, several changes, the same thing twice, two ready-made answers together, Tuition and Online business, and simple ones that must stay simple) on a made-up ledger, once the ordinary way and once with Agent mode, and then the older sample messages with it off and on. It needs your own key and never touches your ledger. On your computer, with [Node](https://nodejs.org) 18 or newer and Git:

```
git clone https://github.com/mish-nayeem/MoTa.git
cd MoTa
node agent/eval.js after
```

It asks for the key ([Google AI Studio](https://aistudio.google.com/apikey) → *Create API key*). Paste it there and press Enter: it isn't shown, saved or sent anywhere but Google. Don't put it in a file, a command or a chat.

| Command | Asks |
|---|---|
| `node agent/eval.js after` | the 50 messages with Agent mode, about 13 minutes on the free tier |
| `node agent/eval.js before` | the same ones the ordinary way, about 6 minutes |
| `node agent/eval.js old` | the older 44 messages with Agent mode off and on, about 9 minutes |
| `node agent/eval.js list` | every message in the list of abilities and the everyday ones, 646 of them, about 65 minutes |
| `node agent/eval.js` | the first three |

Add `--show` to see every answer, `--only 3,7` for some messages, `--bangla` for answers in Bangla, `--rpm 5` if the limit a minute runs out often. If the day's free limit runs out it stops and says the command to go on with. The last lines are the score.

The score hasn't been measured yet, because that needs a key.

## Everything it can do, in one list
[`ABILITIES.md`](ABILITIES.md) has every feature and every kind of record, and how the agent does each of ask, add, change, delete and explain, with a message to try in Banglish, Bangla and English. Where it can't, the reason is written. The list itself is `agent/abilities.js`; the app doesn't load it. After changing it, run `node agent/abilities.js` to write the table again.

`tests/abilities.test.js` (part of `npm test`) reads the features, the kinds of record and the actions from the app, the database rules and the engine, and fails when one of them isn't in the list, when a line has no message, no test or no reason, or when a message doesn't do on the phone what the list says.

## When the agent can't do it itself
It never ends at "I can't do that" for something MoTa can do. `agent/opens.js` works out on the phone which feature the message is about, and then:
1. **It opens that feature's own form** with what was understood filled in (name, amount, date, person), or its page when it has no form, and says in one line what it opened. Nothing is saved: the user checks it and taps Save.
2. **The feature is off:** it offers a button to turn it on, and then opens the same form. If the [Admin page](README.md#admin-what-everyone-gets) keeps it from people, it says it isn't available yet and offers nothing.
3. **MoTa really can't do it** (send real money, read a photo, call someone, give advice on shares): it says so and names the nearest thing it can do.

**A business sale is never an ordinary earning by itself.** With Online business on, "1500 takay bikri korlam" opens the sale form; under it, *It's my own earning* goes the ordinary way. When it could be either ("purono phone bikri korlam 8000") it asks. In a message with several entries only that line is asked about. Without Online business nothing changes: a sale is an earning, as before.

Nothing about what was opened goes to the AI, and the names in a room or of a student are matched on the phone.

**Tests.** `agent/everyday.js` has three ordinary messages for every feature, in Banglish, Bangla and English. `tests/opens.test.js` runs all of them as the app does: with what the AI should make of them, with the AI not understanding them, in Agent mode, with the feature off, and with it kept back. [`EVERYDAY.md`](EVERYDAY.md) is the table of what each ends with; `node tests/everyday-run.js` writes it again.

## Questions about the app
"settings kothay?", "night glow off korbo kivabe?", "office claim ki kaj kore?": the agent also knows MoTa itself (`agent/guide.js`, loaded at the first such question).
- **One text for everything.** The guide is put together on the phone from what the app already says: the *i* cards (`lib/info.js`), About the app (`lib/about.js`), the rows of More and Settings with their way (*More → Settings → App lock*), and what the agent can do. Change one of those and the answers change too. Only `GENERAL` in `agent/guide.js`, a few facts no single card has, is written for this.
- **How a question is known.** A plain one ("Settings kothay") is noticed on the phone (`isAppQuestion` in `agent/core.js`) and takes one AI call. For any other the model says `app_help`, and the second call answers. In Agent mode, a message that also asks about money gets the same guide through the `app_guide` tool.
- **What goes to Google:** the question, the last two of this kind with their answers, and the guide. Nothing from your ledger.
- **Nothing made up.** A way like *More → Settings → Theme* in an answer is checked against the names on the screens. One that isn't there is asked again once, and never shown.
- **The button under the answer** opens the page, the form or Choose features. It never changes a setting by itself; for Agent mode the button is its switch and says so (*Turn off Agent mode*). *How it works* opens the feature's *i* card.
- **Without the AI** (Claude or Ollama engine, no internet for Gemini, the free limit used up) the feature is found by its words, and its own help is shown.
- **What the owner chose for everyone:** a feature the [Admin page](README.md#admin-what-everyone-gets) hides isn't told about, and for Night glow or Moving light without a switch in Settings it says so; the owner is sent to *More → Admin*.
- **Tests:** `tests/guide.test.js`, and one in `tests/e2e.test.js`.

## Setup: Gemini (default, works on phone)

1. Open the Firebase console → project **money-ledger-fdda7** → **AI Logic** (in the left menu, under the AI or Build group).
2. Press **Get started** and choose the **Gemini Developer API** (the free option). Firebase turns on the needed APIs for the project.
3. Open MoTa, sign in, go to **Agent**. The status should say **Ready · Gemini gemini-3.5-flash-lite**. Type a message.

- **Busy servers:** when Google says Gemini is overloaded (a 429 or 503 that isn't your quota), MoTa waits and asks again up to three times (about 14 seconds in all) before saying "Gemini is busy right now". Your free limit isn't touched by those tries failing; tap **Retry** a minute later.
- **Model:** the default is `gemini-3.5-flash-lite`. If Google retires it or you want another one, change it for everyone in **More → Admin** (*Gemini model for everyone*), or on one phone in **Agent → Settings**. The console's AI Logic page lists the available models and their free limits.
- **If it says "Gemini isn't turned on"**, step 2 isn't finished. **"Free Gemini limit reached"** means wait a minute (per-minute limit) or until tomorrow (daily limit).
- **If it says "Security check (App Check) failed"**, see App Check below.

### App Check (protects your free quota)

The Firebase config in the page is public, so without App Check anyone could call Gemini with your project from their own page and use up your free limits. With App Check, Google only accepts Gemini requests that carry a token proving they came from MoTa's site. MoTa gets that token with an invisible, score-based reCAPTCHA check from **Google Cloud Fraud Defense** (formerly reCAPTCHA Enterprise); there's no puzzle to solve. Firebase no longer accepts new App Check registrations with reCAPTCHA Classic (v3 keys from google.com/recaptcha/admin), so MoTa uses Fraud Defense.

MoTa already has the Fraud Defense **key ID** (site key) for `mish-nayeem.github.io` in `index.html` (`APP_CHECK`). App Check runs on that site only; on any other address (for example `localhost`) it's off, unless you add `?appcheck` to the URL.

1. **Register:** Firebase console → **App Check** → **Apps** → the MoTa web app → **Fraud Defense (formerly reCAPTCHA Enterprise)** → paste the same key ID → Save. There's no secret key for this option.
   To make a new key: Google Cloud console → project money-ledger-fdda7 → **Fraud Defense** → **Create key** → Web, domain `mish-nayeem.github.io`, checkbox challenge off. Then put its key ID in `APP_CHECK` and in Firebase.
2. **Check:** use the agent on the live site a few times, then open App Check → **APIs** → **Firebase AI Logic**. Your requests should show as **Verified requests**.
3. **Enforce:** once they do, press **Enforce** on Firebase AI Logic. From then on, Google rejects Gemini requests without a valid token. The change can take up to about 15 minutes.

If the agent says **"Security check (App Check) failed"**: reload the page and try again. If it keeps happening, check step 1, and that the key ID in `index.html` is the one registered in Firebase and lists `mish-nayeem.github.io`. To use Gemini anywhere else (another domain, or `localhost` with enforcement on), add that domain to the key, or unenforce. If reCAPTCHA can't load (no internet, or an ad blocker blocking google.com), the agent says so and keeps your message for Retry.

## Setup: Claude (paid, works on phone)

Claude costs money for every message, so it runs through a small server of your own that holds the API key and only answers the people you list. The server (`claude-service`) is a Cloudflare Worker; Cloudflare's free plan is enough, with no card needed there. All of this can be done in a phone's browser.

1. **Credit and key.** Open https://platform.claude.com and sign in. A Claude Pro plan doesn't include API credit, so buy some under **Billing** (the smallest amount is $5) and leave **auto-reload off**: then it can never cost more than what you bought. Under **Spend limits** you can also set a monthly limit. Then make a key under **API keys** and copy it. Don't paste it in a chat or in this repository.
2. **Server.** Open https://dash.cloudflare.com and make a free account. Go to **Workers & Pages** → **Create application** → **GitHub**, connect your GitHub account and choose this repository. Keep the name `mota-claude`, set **Root directory** to `claude-service`, leave the rest, and press **Save and Deploy**.
3. **Two secrets.** Open the new Worker → **Settings** → **Variables and Secrets** → **Add**, type **Secret** for both:
   - `ANTHROPIC_API_KEY`: the key from step 1
   - `ALLOWED_EMAILS`: the Google email you use in MoTa. More than one: separate them with commas. Everyone on it uses your credit.
4. **MoTa.** Copy the Worker's address (`https://mota-claude.….workers.dev`). In MoTa, signed in as the admin, go to **Agent → Settings**, choose **Claude**, paste the address, pick a model and press **Save**. MoTa checks the server, the key and the model first (this is free) and switches only if they work. Do this once on each device.

- **Models:** Haiku 5.5 costs the least and is the default; a message costs up to about 20 times as much on Sonnet 5.6 and up to about 40 times on Opus 5.6. For Opus 5.6, Anthropic keeps requests for 30 days.
- **Limits:** 20 messages a minute for each person (`claude-service/wrangler.jsonc`).
- **How hard it thinks:** `EFFORT` in the same file (`low`, `medium` or `high`). Higher can understand more, but is slower and costs more.
- **Safety filter:** on Sonnet and Opus, a message that Claude's filter stops by mistake is answered by another Claude model instead of failing.
- **Updates:** Cloudflare builds the server again by itself when this repository's `main` changes, so the server and the app stay in step.
- **To stop it:** choose Gemini again in Settings. To cut it off completely, delete the key in the Claude Console.
- **To check how well it understands:** `ANTHROPIC_API_KEY=… npm run eval` in `claude-service` (after `npm install` there) sends the sample messages to Claude and shows which ones it got right. It uses a little credit.

| Message | What to do |
|---|---|
| "The Claude server isn't finished" | One of the two secrets in step 3 is missing |
| "This Claude server doesn't know the Google account…" | Add that email to `ALLOWED_EMAILS` |
| "Claude didn't accept the API key" | Make a new key and save it as `ANTHROPIC_API_KEY` |
| "Your Claude API credit or spend limit is used up" | Add credit, or raise your limit, in the Claude Console |
| "Can't reach your Claude server" | Check the address in Settings, and that the last build on Cloudflare succeeded |

## Setup: Ollama (optional, private, PC only)

You need a Windows, macOS or Linux PC with at least 8 GB RAM (16 GB is better), [Node.js](https://nodejs.org) 18 or newer, and the MoTa code (`git clone https://github.com/mish-nayeem/MoTa`).

### 1. Install Ollama

Follow the official instructions at https://ollama.com/download.

| OS | Install | Start |
|---|---|---|
| Windows | Run the installer from https://ollama.com/download/windows | It starts by itself (icon in the tray) |
| macOS | Download the app from https://ollama.com/download/mac, move it to Applications, open it | Opens in the menu bar |
| Linux | `curl -fsSL https://ollama.com/install.sh \| sh` | Runs as a service; otherwise `ollama serve` |

Check it works:

```bash
ollama --version
curl http://127.0.0.1:11434/api/tags      # should print {"models":[...]}
```

### 2. Download the model

```bash
ollama pull qwen2.5:3b     # about 1.9 GB
ollama list                # qwen2.5:3b should be listed
```

Picking a model for your PC:

| Model | Download | Free RAM needed (roughly) | Notes |
|---|---|---|---|
| `qwen2.5:1.5b` | ~1 GB | ~3 GB | Fast on weak PCs; understands Bangla less well |
| `qwen2.5:3b` (default) | ~1.9 GB | ~4–5 GB | Good balance |
| `qwen2.5:7b` | ~4.7 GB | ~8 GB | Best understanding; slow without a GPU |

On a PC without a graphics card, each message takes a few seconds with 3b and can take longer with 7b. The first message after a pause is slower because the model has to load.

### 3. Start the agent service

```bash
cd MoTa/agent-service
cp .env.example .env         # Windows: copy .env.example .env
npm start
```

It prints:

```
MoTa agent service on http://127.0.0.1:8787
Model qwen2.5:3b is ready.

  Pairing code: K7Q2MX9A
```

Keep this window open while you use the agent.

### 4. Connect MoTa

1. Open MoTa (https://mish-nayeem.github.io/MoTa/) **on the same PC** and sign in with Google.
2. Go to **Agent** → **Settings** and choose **Ollama (this computer only)**.
3. Leave the address as `http://127.0.0.1:8787`, type the pairing code, then press **Connect**.
4. The status changes to **Ready · qwen2.5:3b**.

(Before step 2 choose **Ollama** as the AI engine in **Agent → Settings**, signed in as the admin; that's where the address and pairing code fields are.)

Chrome or Edge may ask to let the site "access other apps and services on this device". Allow it, because that's the agent service. Safari may block a secure site from calling a local address, so use Chrome, Edge or Firefox.

To check your model, run `npm run eval` in `agent-service`. It sends 44 sample Bangla, Banglish and English messages to your Ollama and shows which ones it understood.

### Environment variables (`agent-service/.env`)

| Variable | Default | What it does |
|---|---|---|
| `OLLAMA_MODEL` | `qwen2.5:3b` | Model to use; must be installed with `ollama pull` |
| `OLLAMA_URL` | `http://127.0.0.1:11434` | Where Ollama runs. Keep it on 127.0.0.1 |
| `OLLAMA_TIMEOUT_MS` | `90000` | How long to wait for an answer |
| `HOST` / `PORT` | `127.0.0.1` / `8787` | Where the agent service listens |
| `ALLOWED_ORIGINS` | GitHub Pages site + `http://localhost:8000` | Sites allowed to call the service (exact origins) |
| `ALLOWED_HOSTS` | empty | Extra host names to accept (private network setups only) |
| `FIREBASE_PROJECT_ID` | `money-ledger-fdda7` | Only sign-ins from this Firebase project are accepted |
| `SESSION_DAYS` | `30` | How long a paired browser stays connected |
| `RATE_LIMIT_PER_MIN` | `30` | Messages per minute per paired browser |

No secrets go in this file. None are needed.

### Firestore rules

Publish `firestore.rules` from this repo in the Firebase console (**Firestore → Rules**, paste, **Publish**). These rules replace the simple rules from the README. They still let you read and write only your own data, and they also check every entry on the server:
- only known entry types (earnings, expenses, loans, projects, accounts, transfers, EMIs, budgets, monthly repeats)
- amounts must be above zero (an account's opening balance can be any number)
- a transfer must name two different accounts; only expenses, earnings and loans can name an account
- only a project can be split by meals or keep settle-up payments
- only a monthly repeat can keep a day of the month, the kind it saves as, the months already done and whether it adds itself
- only an expense can have a kind of spending (Food, Shopping…)
- dates must be valid
- no unknown fields
- the agent's audit stamp must name you

All existing kinds of entries still pass, as tested in `tests/rules.test.js`.

**Budgets, monthly repeats and kinds of spending need the latest rules.** Until you publish them, saving one says "The database refused this". Everything else keeps working.

## What the agent can do

The agent can add, change and delete everything in MoTa. Every change shows a preview first and is saved only when you confirm.

| You say | It does |
|---|---|
| "aj lunch e 250 taka khoroch", "বাসা ভাড়া ১২০০০ দিলাম bKash থেকে" | Adds a micro or macro expense, paid from the account you name. It asks if the date or type is unclear |
| "salary 45k pelam aj City Bank e" | Adds an earning, received in that account |
| "Rahim ke 2000 dhar dilam", "mamar kach theke 10000 dhar nilam" | Adds a loan given or loan received |
| "করিমের কাছ থেকে ২,০০০ টাকা পাই", "Karim amar kache 2000 pabe" | Money someone owes you (or you owe them), added as a loan given (or taken). No account changes |
| "Rahim 500 ferot dilo", "Karim er puro taka shodh korlam", "Rahul taka ferot dise" | Records a repayment on that open loan; partial or full. With no amount at all it's the whole loan, and the preview says so. The money goes back into the account you name, or else the one the loan came from, so its balance is right again |
| "bKash theke 2000 cash out korlam, 37 taka charge" | Adds a transfer between your accounts. The charge is a small expense from the sending account. For a cash out it asks the charge (1.85%, 1.5% or none) if you didn't say it |
| "card bill dilam bank theke" | Pays the card from the bank; it offers the full due |
| "Nagad account khulo, 3000 ache", "EBL card, 12000 due" | Adds an account. The kind is worked out from the name (bKash/Nagad → mobile banking, card, bank, FDR/DPS → savings) or asked |
| "bKash e ekhon 4500 ache" | Sets the balance now. The account's opening amount changes so the balance comes out right; past entries stay |
| "phone EMI 2500 taka 12 mash, City card e" | Adds an EMI, on a card if you name one |
| "notun project Cox trip, Nayeem, Noman, Jinan" | Makes a project (split equally, or by the percentages you give) |
| "Sunday shoot e uber 870, Nayeem dise", "Cox trip e lunch 800, Noman 500 ar Nayeem 300 dise" | Adds a cost to that project. When several people paid parts of it, each gets their part (the parts have to add up to the cost) |
| "Sunday shoot er 5000 payment pelam" | Adds an earning linked to the project |
| "notun mess Basa December, Rafi, Sabbir, Nayeem" | Makes a mess month (costs shared by meals) |
| "aj Rafi 2, Sabbir 3 meal" | Writes that day's meals; the month total follows |
| "mess e bazar 850 Rafi dise", "bua 1500 Sabbir dise" | Adds a mess cost. Bazar is shared by meals; rent, bua, Wi-Fi, electricity, gas and water are shared equally |
| "Sabbir manager ke 2000 dise" | Adds a deposit. With no name it goes to the manager (whoever has paid the most), and the preview says so |
| "mess er next month shuru koro" | Starts the next month: same people, fixed bills copied, what's still owed carried over |
| "gotokal er lunch 250 na, 200 hobe", "bKash er transfer e charge 20 chilo" | Changes one entry: amount, date, description, person, account, category, paid by, return date, months or a transfer's fee |
| "Rahim er loan ta delete koro" | Deletes one entry (with its transfer fee or repayments). The toast has *Undo* |
| "ei mashe koto khoroch holo?", "last month e koto income?" | Gives totals for a period and explains how they were calculated |
| "koto taka baki?" | Gives money left for a period |
| "aj ki ki khoroch korsi?", "bKash e ei mashe ki ki" | Lists the entries in a period, by kind or account |
| "bKash e koto ache?", "amar net worth koto?" | Gives account balances (with recent moves for one account) and net worth, also with loans |
| "EMI koto baki?" | Lists EMIs with installments paid, what's left and the next date |
| "ke amar kache taka pabe?" | Lists open loans with what's left and overdue days |
| "Sunday shoot e lav koto?" | Shows project income, costs and net |
| "mess er hisab", "Cox trip e ke koto dibe?" | Shows the meal rate, each person's share and who pays whom |
| "আজকে ১৫,০০০ টাকা বেতন পেলাম ব্যাংকে, ওখান থেকে ৫,০০০ টাকা বিকাশে পাঠিয়েছি আর ১,২০০ টাকার বাজার করেছি ক্যাশ থেকে", "aj nasta 80, bus 30, dupure bhat 150" | Adds several entries of any kind from one message (up to 20): one preview with every line and the totals, one *Confirm*. If a line is unclear it asks about that line by name ("Bus ৳30 — micro or macro?"). A line it can't use is left out, and the preview says so |
| "loan create koro nayeem 6000 pay jisan 7000 pay, ajke oder theke loan nisi", "Rahim ke 500 ar Karim ke 700 dhar dilam" | Several people, each with their own amount: one loan (or repayment) for each person in one preview. If the AI hands back only one of them, MoTa still finds every "name amount" pair written the same way and makes one entry each. Words like bus or bazar, and accounts, are never taken for a person |
| "নীরা ১৫ হাজার, চশমা তেরোশো, আম্মু পনেরশো", "der hajar", "thirteen hundred" | Numbers in words count as written: Bangla (তেরোশো 1300, দেড় হাজার 1500, সাড়ে তিন হাজার 3500, আড়াইশো 250), Banglish (panchsho, der hajar), English (fifteen hundred), and English said into the Bangla mic (থার্টিন হান্ড্রেড). They only become digits when they are clearly money (with hundred, thousand or lakh, before taka, or on their own as an answer), so "দুই বার" stays twice. A name with apu, bhai or mama keeps both words ("সুইটি আপু") |
| "1300", "তেরশো টাকা", "Nov 10", "সবগুলাই হচ্ছে নভেম্বর ১০ তারিখ" (answering *How much?* or *Which date?*) | Read on the phone, with no AI call, so it works even when Gemini is busy. In a list, a date answer goes to every line that has no date of its own. Saying one line again while a list waits ("1500 ammu") fills that person's line and keeps the rest |
| "Food e mash e 5000 budget", "mash e total khoroch 30000 budget" | Sets a monthly budget for all spending, for one kind (Food, Groceries, Transport, Rent, Bills, Shopping, Health, Education, Fun, Fees, micro or macro) or for a word like "Foodpanda". An expense's preview shows how much of the budget is used, and Home shows a bar for each |
| "proti mash er 1 tarikh e basa bhara 8000", "mash er 5 tarikh salary 45000 City Bank e" | Sets a monthly repeat. From its day, Home shows it under *Due now* with *Add* (saves that month's entry, with *Undo*) and *Skip*, and under *Coming up* 3 days before. If you add it yourself ("basa bhara 8000 dilam"), that month counts as done |
| "proti mash er 5 tarikh e Netflix 1100 auto kete nao card theke" | A monthly repeat that adds itself: on its day, the first time MoTa is open (on any of your devices), it saves that month's entry and shows a toast with *Undo*. Undo leaves that month skipped. "Netflix auto bondho koro" turns it off |
| "ajker sob micro ke macro koro", "gotokal er sob khoroch bKash e dao", "ei mash er Uber gula Cox trip e dao" | Changes many entries at once (up to 100): micro or macro, account, description, person or project. Say which ones by a period, a date, an amount or a word |
| "ajker sob khoroch delete koro", "এই মাসের সব প্রজেক্ট ডিলিট কর" | Deletes many at once: entries, or projects with their costs (the preview says how many costs go with them). The toast's *Undo* brings all of them back |
| "sob loan delete koro", "amar sob account muche dao", "Cox trip er sob cost delete koro" | Deletes all of one kind: earnings, expenses (or only micro or macro), loans, transfers, projects, a project's costs, accounts, EMIs, budgets or monthly repeats. Entries that used a deleted account stay, without an account. If you didn't say "all" (sob, সব, everything…), it asks first: all of them, this month or today |
| "যত ডাটা আছে সবগুলো ডিলিট করে দাও", "sob data delete koro" | Deletes everything saved in MoTa: the preview counts each kind (earnings, expenses, loans, projects, accounts…) with their money. *Download a backup first* saves a copy; *Delete* needs a second tap (*Tap again to delete*). *Undo* stays a little longer and brings it all back. Settings on your phone stay |
| "kothay beshi khoroch holo?", "last month er sathe compare koro" | Shows spending by kind for a period, or compares two periods |
| "আমি আগামী ৬ মাসে ৫০,০০০ টাকার একটা বাইক কিনতে চাই, কীভাবে সেভ করব?", "1 bochore 120000 jomate chai" | A savings plan from your last 3 full months: what you earn and spend on average, what you need to put aside each month, and how much less to spend on which kinds (fun, shopping and eating out first; rent, bills, health and education stay). If the goal can't be reached in time, it says how many months it would take |
| "Bashundhara te 3000 shopping korlam", "Bashundhara er sob khoroch Fun e dhoro" | Saves the kind of spending with the expense, or changes it on one or many. Next time the same place is mentioned, that kind is used |
| "budget er ki obostha?", "samne ki ki dite hobe?" | Shows each budget this month, or what's due soon: repeats, EMIs, loans to return and card bills |
| "bKash er hisab main total theke alada koro", "bKash abar main total e rakho" | Keeps an account apart from the main total: its earnings and expenses no longer count in Earned, Spent and Left on Home, in budgets or in the agent's answers about your month. The reply shows how this month's numbers change. Its balance, its page and History still show everything, and moving money to or from it (cash out, send money) is still a transfer. It's a setting on this device, like Choose features, and also a *Count in main total* switch on the account's page and in its form |
| "bKash e taka receive korle ki total change hobe?", "dhar deya taka ferot pele total bade?" | Says whether that changes the main total, for one account or one kind of money (earning, expense, loan, transfer, project cost, EMI), with this month's numbers |
| "ei vabe khoroch korle mash sheshe koto thakbe?" | Where the month is heading: earned and spent so far, the daily pace of micro spending (last month's in the first week), monthly repeats still to come, what's left at the end, and the most you can spend a day without going below zero |
| "Rahim er sathe amar sob hisab" | Everything with one person: loans both ways (what's left, overdue days), money they paid you, expenses that name them, their share in projects and the mess, and who owes whom in all. An exact name wins over a longer one ("Rahim" leaves out "Rahim Uddin") |
| "bKash er page khulo", "last month er macro khoroch dekhao", "3 mash er history" | Opens that page (Home, Earning, Expense, Loan, Projects, Mess, Accounts or History), an account, a project or the mess, for a month or a period. Back comes back to the chat |
| "Food e protimash koto khoroch hoy?", "6 mash er income", "Netflix e mash e koto jay?" | Month by month for the last 6 months (or 3, or this year): one kind of spending, a word, earnings, or earned, spent and left. With the average of the full months, the highest and lowest, and this month so far against the average |
| "ei bochor kar kach theke beshi income holo?" | Where the money came from in a period, by the person or company (or the description when no one is named), with each one's share |
| "kono entry ki duibar likhe felsi?" | Lists entries that may have been written twice: same kind, date and amount, with matching or empty descriptions. Nothing is changed; it says how to delete one |
| "proti mash e ki ki subscription e taka jay?", "aj ar koto khoroch korte pari?" | Finds spending that comes back every month (in 3 or more of the last 6 full months, once or twice a month, at about the same amount) and says how to set it as a monthly repeat. The second one is the month forecast with the daily limit |
| "aj Rahim ar ami lunch 600, ami dilam bKash theke", "Karim, Joy ar ami pizza 1500, Karim dise" | Splits a bill equally. Your share is an expense. If you paid, the others' shares become loans you gave them (owed to you), from the account you paid with. If someone else paid, your share is also a loan from them (you owe it). One preview, one Confirm |
| "ekhon je ta save korla seta bhul, muche dao", "last ta delete koro" | Takes back the last thing the agent saved: shows it (all of it, when several were saved at once) as a delete preview with when it was saved. After *Delete*, *Undo* brings it back |
| "ei mashe kon account theke koto khoroch holo?" | Money in and out of each account in a period: earned, spent, transfers and loans, plus what wasn't linked to an account |
| "Rahim ke taka ferot chawar ekta message likhe dao" | Writes a polite message asking for an open loan back, with what's left and the return date. *Copy* and *Share* buttons sit under it; nothing is sent by itself |
| "ei mash er report dao", "last month kemon gelo?" | A month in one look: earned, spent and what you kept, spending against last month (the same days, part way through a month), the top kinds, the biggest cost, kinds higher than usual, days with no spending, budgets and loans |
| "5000 takar jacket kinle ki hobe?", "30000 er phone kinte pari?" | Whether you can afford it now: how this month ends after it, the money in your accounts (cards not counted), what's due in the next 30 days (card bills, loans to return, monthly repeats) and the budget it counts in. Nothing is saved |
| "last kobe bazar korsilam?", "Rahim ke last kobe taka dilam?" | The last time, the times before, how many in 90 days and, when it comes regularly, about when the next one is |
| "gotokal er lunch ta aj abar add koro", "same ta abar dao", "last bazar er moto aj o bazar 1500" | Adds an earlier expense or earning again as a new entry (today unless you say a day), with the same account and kind. A new amount you say is used. If different entries match, it asks which |
| "kon din beshi khoroch hoy?", "weekend e koto khoroch hoy?" | The shape of your spending (the last 3 months unless you say a period): daily spending by day of the week, the highest and lowest day, weekends (Fri–Sat) against other days, the first half of the month against the second, the busiest day and days with no spending |
| "kivabe khoroch komabo?", "kothay save korte pari?" | Where you could spend less, from the last 90 days: small things that add up, eating out and delivery, subscriptions, weekends, a kind that is up this month and a big kind with no budget. Each with about how much a month it saves, and the total for a month and a year. Nothing is saved |
| "Rahim ar amar dhar kata-kati koro" | When you lent someone money and also borrowed from them, cuts the two against each other: both go down by the smaller one (oldest loans first), no money moves and no account changes. Saved as repayments on both sides, after a preview |
| "ei mash er hisab CSV file e dao", "last month er khoroch er PDF statement dao" | Opens History for that period (all time unless you say one, and only one type if you say it) and downloads it as an Excel (CSV) file, or opens the print window to save a PDF statement. For one day ("ajker hisab er PDF dao", "12 tarikh er PDF dao"), it makes that day's own PDF, ready to save or share. It asks which if you don't say |
| "Laptop er jonno 80000 er goal, December 2027 er moddhe", "6 mash e 30000 jomabo Eid er jonno" | Starts a savings goal: the amount, and a date or a number of months if you say one (this month counts as the first). The preview shows how much a month it takes |
| "Laptop goal e 2000 rakhlam", "goal e 500 joma korlam" | Puts money aside for a goal (today unless you say a day). With one open goal it picks that one; with more it asks which. The preview shows the goal before and after, and reaching it gets confetti. Your accounts don't change: it only counts what you put aside |
| "amar goal koto dur?", "Laptop goal koto dur?" | Each goal: saved, what's left, how much a month keeps it on time, and the last money put aside. "Laptop goal 90000 koro" or "Laptop goal delete koro" change or delete one |
| "amar jonno budget banao", "mash e 25000 er moddhe budget banao" | Budgets made for you from the last 3 whole months (or this month so far, from the 10th): one for each kind you spend ৳300 or more on a month, up to 6. Rent, bills, health, education and fees stay at what they cost; the rest are 10% lower (15% when you spend 80% of what you earn, 20% when you spend more than you earn). With a total, the rest are shared out to fit. A kind that already has a budget is updated; budgets you made yourself for other things stay |
| "salary 45000 pelam, kivabe vag korbo?" | A plan for a salary: what's due before the next one (monthly bills, EMIs not on a card, card bills and loans you owe), each goal's share (its month for a dated goal, 10% shared by undated ones, at most half of what's left after bills), and what's left a day until the next salary (your monthly repeat's day, or 30 days). *Save* puts the goals' shares aside. With no goals it answers with a 10% saving suggestion. After you save a salary, in the chat or with the form, MoTa offers **Plan it** |
| "rat 9 tay summary dio", "summary te amount dekhabe na", "rater summary bondho koro" | The nightly summary on this phone: its time (noon to 11 PM), amounts shown or hidden on the lock screen, or off. Turning it on the first time opens its sheet, because the browser only asks for notifications after a tap |
| "kal bikal 5 tay doctor, 800 taka lagbe", "aj bazar: chal, dal, tel" | Adds a task (only while **Tasks** is on; otherwise it says so and offers *Choose features*): its day and time, what it may cost, its steps, who does it, a repeat or a project. The day is taken from your own words |
| "doctor er kaj ta done", "bazar 650 dilam, kaj ta done", "ajker sob kaj done" | Ticks one task, or all of a day's. With an amount said, the expense and the done task are one list to save |
| "doctor er task ta porshu koro", "ajker kaj gula kal e nao" | Changes a task, or moves many to another day |
| "ajke ki ki kaj ache?", "late kaj ki ki?", "Rafi er kaj gula" | Lists tasks: open, late, a day's, a person's, a project's or done ones |
| "Anika ke ajke poraisi", "1 ar 3 tarikh e Mim er class nisi", "ajker sob class nisi" | Counts a class (only while **Tuition** is on; otherwise it says so). Without a name it's the student who has a class that day, or it asks. The preview shows the count before and after; a day that's already counted isn't counted twice |
| "gotokal Anika r class hoy nai, remove koro", "ajke Anika ke porabo na, cancel koro" | Takes a class off the count, or takes one that's planned off that day. The other weeks stay |
| "Anika ke shoni shom budh bikal 5 tay porai, dedh ghonta", "kal Mim er class 7 tay" | Sets class days and times, for every week or one day (it asks when it can be either). It says with whom it clashes and which times are free |
| "Anika theke Mim er basa 20 minute", "amar basa theke Rafi 3 km", "Anika r basa Mirpur 10 e" | How far the homes are, and where. It says if a class clashes because of it |
| "Anika r basay jete ekhn kotokkhon lagbe?", "ajke kokhon ber hobo?", "rastay jam kemon?", "Anika theke Mim er basay jete koto somoy lagbe?" | How long the way takes now with the traffic, and when to leave. MoTa asks Google Maps from your phone, with your own key (*Tuition* → *How long is the way now?*); the AI only reads your question. Without the map it tells what you wrote |
| "kal Anika, Mim ar Rafi ke porabo 4 ta theke rat 9 tar moddhe, time ta thik koro" | Puts a day's classes in the order with the least time on the way, with the times and when to leave home. It says what doesn't fit and which distance it doesn't know |
| "kal kar kar class ache?", "Anika r koyta class hoise?", "kono clash ache?" | A day's classes, a student's count and next class, the week, clashes, and who owes a fee |
| "Anika beton 5000 dilo" | An ordinary earning; while Tuition is on it also counts as that student's fee |
| "cancel", "thak" | Drops the current draft |

**Typing:** Enter starts a new line, so you can write one thing per line. Nothing is sent until you tap the round **↑** Send button (on a keyboard, Ctrl + Enter or ⌘ + Enter also sends). If a single entry would leave out an amount you wrote ("bhat 120, rickshaw 40" saved as only Bhat), the preview says "You also wrote Rickshaw ৳40, which isn't in this preview", so nothing is lost silently.

Tap **What I can do** in the top bar on the Agent page for this whole list in the app: each group in its own colour, with a search box. The groups are also buttons along the top (All, Add, Change…, with how many each has), like a shop's categories: tap one to see only that group, and the search then looks in it. The buttons stay at the top while the list scrolls. It and the Settings button (sliders) sit in the top bar, so they're there however far down the chat you are. Tap an example to put it in the message box, change it, then Send. Something that needs a feature that's off (an account type, EMI, Mess) says where to turn it on.

To find an entry to change or delete, say what it was (a word from it, a name), its date or its amount. If several fit, it lists the newest six to pick from. To change many at once, say which ones (a period, a date, an amount or a word). To delete, you can also say "all": all of one kind, or everything; without "all" it asks which.

**Kinds of spending** (for budgets and "kothay beshi khoroch") are worked out on your device from each expense's description, like lunch or biriyani → Food, uber or rickshaw → Transport, Bashundhara or Daraz → Shopping. A kind you name yourself is saved with the expense and wins over the words. An expense whose description doesn't fit any kind is counted under *Other*.

**It remembers what you did before.** When you don't say micro or macro, which account, or the kind of spending, the agent looks at your earlier entries for the same place, thing or person (a shared word like "Bashundhara", "Netflix" or "Salary") and uses what you chose then: micro or macro and the kind if two in three agree, the account only if nearly all of them used the same one. The preview shows a *Remembered* row, like "macro expense, from bKash, like your last “Bashundhara”", and *Change* changes it. Nothing new is stored for this: it reads the entries already on your device, and the AI never sees them.

**Alerts on Home:** *This week* compares what you've spent so far this week with the same days last week, and names the kinds that went up the most (by ৳200 and 20% or more, or ৳1,000 on something new). An expense's preview warns when it takes a budget past 80% and when it goes over. These show when you open MoTa; see Limits for notifications while it's closed.

**Paste an SMS:** copy a bKash, Nagad, Rocket, Upay, bank or credit card SMS and paste it in the message box (or tap *Paste a bKash, Nagad or bank SMS* in an empty chat). Several SMS at once are fine; they come up one by one.

- **Read on your device.** `lib/sms.js` reads the SMS in the browser. Its text is never sent to Gemini, Claude or Ollama, and later messages don't send it as context either. That's the same with Agent mode on.
- **What it becomes:**

  | SMS | Saved as |
  |---|---|
  | Money received, salary credited | Earning into that account |
  | Send money, payment, card purchase, bank debit | Expense from that account. It asks micro or macro; a send-money fee is added to the amount |
  | Recharge | Micro expense |
  | Bill payment | Macro expense |
  | Cash out, ATM withdrawal | Transfer to Cash with its fee |
  | Cash in | Transfer from Cash |
  | Add money | Transfer from the bank it names |
  | Card bill payment | Transfer to the card; it asks from which account |

- **Which account:** the wallet's name (bKash, Nagad…), or the account whose name has the SMS's last 4 digits (name it "City Bank 1234"), or the only account of that kind.
- **Balance check:** the preview shows the balance in the SMS next to what MoTa will show. If they differ, after saving it offers *Set to ৳X* (only the opening amount changes).
- **No accounts yet:** if the account isn't in MoTa yet, it offers to add it with the SMS balance. Without accounts, a cash out saves only its charge, and a cash in has nothing to add.
- **No double entries:** the same SMS always gets the same id (from its TrxID), so pasting it twice says "already in MoTa".

**Voice:** tap the mic next to the message box and speak in Bangla (**বাং**, the default) or English (**EN**; tap the language button to switch). The browser turns speech into text in the message box. It keeps listening through pauses and sends nothing until you tap **Send**; then the words go to the agent like a typed message, so the preview and *Save* step stay the same. Tap the mic again (or type in the box) to stop listening and fix the words before sending; after a minute of quiet it stops by itself and the words stay. Bangla digits (২৫০) are read as numbers. Voice typing needs Chrome or Safari with internet and microphone permission; the speech itself is handled by the browser (Google or Apple), not by MoTa.

**Heads-ups after a save:** when the agent saves an expense or earning, the phone checks it against your entries: the same day, amount and words as one already saved (*Heads-up: Entered twice? “Singara” ৳40 was already added today. If it was a mistake, say “last ta undo koro”.*), or a kind of spending far above a usual day of it (*Food today: ৳950, about 3 times a usual Food day (৳300).*). Two alike in one message ("cha 20, cha 20") were meant, and a copy you asked for ("singara ta abar dao") already says so in its preview, so neither is called twice. Like everything else, this is worked out on the phone (`oddSpend` in `agent/core.js`); the model never sees it.

**Replies read aloud:** after a message you spoke, the agent reads its reply aloud: the answer, a preview's main lines and what to tap, or the choices it offers. Tap the speaker on the latest reply to hear it again, or to stop it. The replies are written in English, so an English voice reads them (an Indian English one when your phone has it); ৳ is read as "taka". Agent settings (the gear) → **Read replies aloud**: *When I use the mic* (the default), *Always* or *Never*. It uses the phone's own voices, so nothing is sent anywhere.

## Data model

MoTa keeps the ledger in one collection, `users/{uid}/entries`, with a `type` field. The agent uses the same documents the app already uses, so there is no second ledger.

| Type | Fields (existing) | Added by this change (optional, extra) |
|---|---|---|
| `earning` | `date, amount, desc, party, createdAt` | `projectId`: links income to a project |
| `micro` | `date, amount, desc, expr, createdAt` | `cat`: the kind of spending, when you named it or the agent remembered it |
| `macro` | `date, amount, desc, createdAt` | `cat`, as above |
| `loanIn`, `loanOut` | `date, amount, party, desc, returnDate, settled, createdAt` | `repayments: [{date, amount, accountId?, ...}]`; open amount = `amount − sum(repayments)`. A repayment with `accountId` adds to that account (a loan given) or takes from it (a loan taken) |
| `project` | `name, date, members[], items[{cat,label,amount,paidBy}]` | Items added by the agent also carry the audit fields |
| `budget` | new | `name, amount, createdAt`: a monthly limit; `name` is "All spending", a kind of spending, "Micro" or "Macro" |
| `goal` | new | `name, amount, date ("" or the last day it's for), deposits[{date, amount, ...}], createdAt`: money put aside by the agent carries the audit fields in its deposit |
| `task` | new | `name, date ("" or a day), time, state (todo/doing/done), doneOn, every (day/week/month), day, did[] (days a repeat was ticked), party, cost, projectId, steps[{t, ok}], desc, star, createdAt`. It never counts as money |
| `recurring` | new | `name, amount, entryType (micro/macro/earning), day (1–31), date (first one), done[] ("YYYY-MM" months added or skipped), accountId, auto (adds itself), createdAt` |

The agent also writes the app's own `account`, `transfer` (with its `_fee` expense), `emi` and mess entries (`split: "meals"`, `members[].days`, `payments[]`) exactly as the app's forms do.

An entry added from a monthly repeat gets an id made from the repeat and the month, so the same month can't be added twice. Changing a saved expense between micro and macro saves it again under a new id (the type of a saved entry never changes) and deletes the old one, in one transaction.

Every entry the agent makes (and each project cost or payment it adds) also stores `source: "ai_agent"`, `operationId` and `createdBy` (your uid). A transfer's fee entry doesn't, because its id is the transfer's id + `_fee`. Changes and deletes keep the entry as it was otherwise; they add no stamp. Your message text is never stored in Firestore.

**Memory** is beside the ledger, in `users/{uid}/memory/{1 to 50}`, a document for each fact: `{kind: "nick", nick, what, amount?, account?, earn?, at}` or `{kind: "habit" | "plan", text, at}`. The number in its id is what keeps it to 50. Only the owner can read or write it.

**Kept apart** (an account left out of the main total) is not stored in Firestore: it's a list of account ids in this browser's `localStorage` (`mota-apart`), sent to the planner as `ctx.apart`. So no rules change; set it on each device you use.

**Migration:** none needed. All new fields are optional and old entries work as before.
**Rollback:** deploy the previous `index.html` and the earlier simple rules. Agent-made entries stay valid normal entries. Older app versions ignore `projectId`, `repayments` and the audit fields. Note that an older version shows a partly repaid loan at its full amount.

## Safety features

- **Confirmation:** nothing is saved, changed or deleted without pressing *Save* (or *Delete*) on the preview. *Change* re-checks the draft and shows it again. ✕ writes nothing. A delete from the chat can be undone from the toast, like one from a list. Deleting all of a kind, or everything, needs a second tap on *Delete*, and offers a backup first.
- **No stale changes:** a change or delete remembers what the entry looked like in the preview. If it changed in between (on another device, say), nothing is written and the agent asks you to try again.
- **No double saves:** each draft gets a random operation id when it is created. The id is stored with the draft (also across a page reload) and used as the document id. Saving runs in a Firestore transaction that first checks the id. A retry or double click finds the id and doesn't save again.
- **All-or-nothing writes:** each action runs in one Firestore transaction, also when it touches more than one document (a transfer and its fee, a new mess month and the old one's carried dues, several entries from one message, a change to many at once). If any one of them changed since the preview, nothing is written. A delete of more than 200 is written in parts of 200, each all or nothing. Repayments re-read the loan in the transaction, so two repayments at once can't take it below zero.
- **Money:** all agent math uses whole poisha (integers). Amounts with more than 2 decimals are rejected.
- **Isolation:**
  - Firestore rules: you can only reach `users/<your uid>`.
  - The service: a pairing works only together with the same Google sign-in it was made with.
  - Chat history (last 40 messages) and the open draft are stored per uid in this browser only, never in Firestore. Clear them with **Agent → Connect → Clear chat history**. Signing out hides them; another account on the same browser has its own.
- **Prompt injection:** the model can only return the fixed JSON shape. The service rejects any output with unknown fields, and the app re-checks everything. Instructions inside a message can't skip confirmation or reach the database.
- **Local service:**
  - Listens on 127.0.0.1 only.
  - Allows only the listed sites (CORS).
  - Accepts only `localhost`/`127.0.0.1` as the address (blocks DNS-rebinding tricks).
  - Needs a valid Firebase ID token plus a pairing token. The pairing code is used once and changes after 5 wrong tries.
  - Has rate limits and a 32 KB request limit.
  - `/health` shows only the status and model name.

## Limits

- **Gemini privacy:** with the Gemini engine, the text you type in the Agent tab (and the open draft's fields) goes to Google. Your saved entries don't, unless you turn on Agent mode: then the names, amounts and notes a question needs go too, and the facts from its memory a message needs. On the free tier Google may use what it gets to improve its products. Use the Ollama engine if that matters for a message.
- **Claude privacy:** with the Claude engine, the text you type in the Agent tab (and the open draft's fields) goes through your Cloudflare Worker to Anthropic. Your saved entries, your name and your email are never sent to Anthropic, and the Worker doesn't store or log messages. Agent mode doesn't work with Claude yet, so this is the same whether it's on or off.
- **Gemini limits:** the free tier has per-minute and per-day limits that depend on the model and change from time to time. See them in Google AI Studio (aistudio.google.com → your project → rate limits) and request counts in the console's AI Logic → Monitoring page. Each agent message is one request; with Agent mode on, a message that needs looking up takes 2 to 5. The daily limit resets at midnight Pacific time.
- **reCAPTCHA:** on the live site, Gemini requests are checked by Google reCAPTCHA (Fraud Defense, see App Check). It has a free monthly allowance; with a 1-day token MoTa needs about one check per device per day. The reCAPTCHA badge is hidden, so the Agent settings show the required notice instead.
- **Ollama, same PC only:** a phone's `localhost` is the phone, not your PC. The agent works only in a browser on the PC running Ollama and the service. To use it from a phone you'd need a private encrypted network such as Tailscale, with `HOST` and `ALLOWED_HOSTS` set for it. That setup is not tested. **Never expose Ollama (port 11434) or the service to the internet.**
- **PC must be on:** the PC and the service must be running. If the service is stopped, the Agent tab says so and the rest of MoTa works as normal.
- **Reconnect after restart:** restarting the service forgets paired browsers, so Connect again with the new code.
- **Not done by the agent:** interest, a live room's tasks, money others will pay you later (receivables) and statement matching. The agent explains this instead of guessing.
- **Only what you set up saves by itself:** a monthly repeat adds its entry only when you asked for that ("auto"); others wait for *Add* on Home. Budgets only warn; they never block a save. An account name it can't find is shown as a note and the entry is saved without one.
- **Many at once:** at most 20 lines in one message, 100 entries in one change and 5000 in one delete. A transfer's fee isn't changed with "all expenses"; change the transfer instead.
- **No alerts while MoTa is closed:** weekly reports, budget warnings and repeats that add themselves happen when you open MoTa. Push notifications while it's closed need a server that runs on a schedule (Firebase Cloud Functions), which needs the paid Blaze plan, plus sending the week's totals somewhere outside your phone. MoTa stays on the free Spark plan, so they aren't built.
- **Savings plans** use whole months before this one (up to 3) and leave out loans, transfers and EMIs. With no full month of entries yet, the agent says so instead of guessing.
- **Cards and limits:** a card added by the agent has no limit or bill dates yet; add them in More → Accounts.
- **Model mistakes:** small models misread messages sometimes. That's why every save has a preview and why amounts and dates are cross-checked with your text. Run `npm run eval` to see how your model does.
- **Free tier (Spark):** each confirmed save costs 1 read + 1 write (2 of each for a transfer with a fee or a new mess month; one of each per entry for several entries or a change to many). Chat and drafts live in your browser and cost nothing. The existing app reads all your entries once each time it opens. Spark has daily limits on reads and writes; check the current numbers at https://firebase.google.com/pricing. When a limit is hit, saves fail with an error and the draft stays, so you can confirm again the next day.
- **Dates:** your browser's time zone is used, like the rest of MoTa. Weeks start on Saturday.

## Tests

```bash
npm install
npm test                 # 390 unit tests: schema, guards, drafts, writes, queries, local service, Gemini adapter, Claude server, history, projects and the mess, accounts, backup and CSV, SMS, several entries, budgets, monthly repeats, many at once, memory, savings plans, repayments into accounts, weekly alerts, accounts kept apart, what counts, month forecast, a person's summary, opening pages, month-by-month trends, income sources, entries written twice, monthly regulars, split bills, taking back the last save, money by account, loan reminder messages, several people's loans in one message, amounts left out of a preview, month reports, can I afford it, the last time, adding an entry again, the shape of spending, where to spend less, loans cut against each other, statement downloads, names in Bangla letters, deleting many projects, the What I can do list, a project cost paid by several people, deleting all of a kind or everything, numbers in words, replies read on the phone, Gemini's busy servers, savings goals, budgets made for you, salary plans, the nightly summary, budget alerts and the mid-month heads-up on the phone, an entry written twice, a day far above usual, the day money runs out, Wrapped
npm run test:firebase    # 120 tests on the Firebase emulators: rules, user isolation, transactions, browser end-to-end
```

The end-to-end test drives the real page in Chromium (phone size) against the real agent service and Firebase emulators. It uses scripted stand-ins for Ollama, Google's Gemini endpoint, reCAPTCHA, the App Check token exchange, the browser's speech recognition and Google Drive (the real Firebase 13.4.0 AI and App Check SDKs run in the page), so the tests check the app's handling of model answers, not the model's own accuracy. Use `npm run eval` for Ollama; for Gemini, try real messages in the app.
