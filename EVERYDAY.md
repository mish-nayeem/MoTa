# Three everyday messages for every feature

Written by `node tests/everyday-run.js` from the list in `agent/everyday.js`; don't change it here. `tests/opens.test.js` runs every message in all three languages, with what the AI should make of it and again with the AI not understanding it. What Gemini really makes of them is measured with `node agent/eval.js list`.

Of 144 messages: 36 answer, 42 preview, 27 page, 27 form, 9 answer from the guide, 3 looked up in agent mode.

## Cash

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| Cash e koto ache? | ক্যাশে কত আছে? | how much cash do I have? | Answer | • Cash: ৳3,000 · Last moves: · 11 Dec · Transfer bKash → Cash · +৳1,000 | Page: Accounts |
| aj cash theke bazar 850 | আজ ক্যাশ থেকে বাজার ৮৫০ | groceries 850 in cash today | Preview | Type: Micro expense · Amount: ৳850 · Date: 2026-12-15 · Paid from: Cash · ৳3,000 → ৳2,150 · Description: Bazar | Page: Accounts |
| cash e ekhon 2000 ache | ক্যাশে এখন ২০০০ আছে | I have 2000 in cash now | Preview | Type: Balance update · Account: Cash · Balance before: ৳3,000 · Balance now: ৳2,000 · How: The opening amount changes so the ba… | Page: Accounts |

## Mobile banking

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| bKash e koto ache? | বিকাশে কত আছে? | what's my bKash balance? | Answer | • bKash: ৳3,650 · Last moves: · 13 Dec · Uber · −৳350 · 11 Dec · Transfer bKash → Cash · −৳1,000 | Page: Accounts |
| aj bKash theke 1000 cash out korlam | আজ বিকাশ থেকে ১০০০ ক্যাশ আউট করলাম | cashed out 1000 from bKash today | Preview, after asking “Was there a charge (fee)?” | Type: Transfer · Amount: ৳1,000 · Date: 2026-12-15 · From: bKash · ৳3,650 → ৳2,650 · To: Cash · ৳3,000 → ৳4,000 | Page: Cash out / Page: Accounts |
| amar Nagad account add koro | আমার নগদ অ্যাকাউন্ট যোগ করো | add my Nagad account | Preview, after asking “How much is in it now?” | Type: New account · Name: Nagad · Kind: Mobile banking · Balance now: ৳500 | Page: Accounts |

## Bank

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| City Bank e koto taka ache? | সিটি ব্যাংকে কত টাকা আছে? | how much is in City Bank? | Answer | • City Bank: ৳20,000 | Page: Accounts |
| aj City Bank theke bKash e 2000 nilam | আজ সিটি ব্যাংক থেকে বিকাশে ২০০০ নিলাম | moved 2000 from City Bank to bKash today | Preview | Type: Transfer · Amount: ৳2,000 · Date: 2026-12-15 · From: City Bank · ৳20,000 → ৳18,000 · To: bKash · ৳3,650 → ৳5,650 | Page: Accounts |
| bank er page ta khulo | ব্যাংকের পেজটা খোলো | open my bank page | Page | Opening City Bank. | Page: Accounts |

## Credit card

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| card er bill koto hoise? | কার্ডের বিল কত হয়েছে? | how much do I owe on my card? | Answer | • Visa card: due ৳0 · ৳50,000 available | Page: Accounts |
| aj Visa card diye juta 1500 | আজ ভিসা কার্ড দিয়ে জুতা ১৫০০ | shoes 1500 on my Visa card today | Preview | Type: Micro expense · Amount: ৳1,500 · Date: 2026-12-15 · Paid from: Visa card · due ৳0 → due ৳0 · Description: Shoes | Page: Accounts |
| card er limit 60000 koro | কার্ডের লিমিট ৬০০০০ করো | set my card limit to 60000 | Form | I opened Visa card with limit ৳60,000 filled in. Check it, then tap Save changes. | Form: Visa card |

## Savings & FDR

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| DPS e koto jomlo? | ডিপিএসে কত জমলো? | how much is in my DPS? | Answer | • DPS: ৳10,000 · matures on 1 Jan 2029 | Page: Accounts |
| aj cash theke DPS e 2000 rakhlam | আজ ক্যাশ থেকে ডিপিএসে ২০০০ রাখলাম | put 2000 from cash into my DPS today | Preview | Type: Transfer · Amount: ৳2,000 · Date: 2026-12-15 · From: Cash · ৳3,000 → ৳1,000 · To: DPS · ৳10,000 → ৳12,000 | Page: Accounts |
| DPS er maturity kobe? | ডিপিএস-এর মেয়াদ কবে শেষ? | when does my DPS mature? | Answer | • DPS: ৳10,000 · matures on 1 Jan 2029 | Page: Accounts |

## EMI

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| phone er EMI koto baki? | ফোনের EMI কত বাকি? | how much of the phone EMI is left? | Answer | • Phone: ৳2,500/month, 4 of 12 paid · ৳20,000 left · next 2027-01-05 · Still to pay: ৳20,000, ৳2,500 a month | Page: EMI |
| fridge kinlam EMI te, mash e 3000 kore 12 mash, aj theke | ফ্রিজ কিনলাম EMI-তে, মাসে ৩০০০ করে ১২ মাস, আজ থেকে | bought a fridge on EMI, 3000 a month for 12 months from today | Preview | Type: EMI · Each month: ৳3,000 · Name: Fridge · Months: 12 · Total: ৳36,000 · First installment: 2026-12-15 | Page: EMI |
| ei mash er EMI dite hobe kobe? | এই মাসের EMI কবে দিতে হবে? | when is my next EMI due? | Answer | Due now, not added yet: · • 5 Nov · House rent ৳13,000 (add or skip it on Home) · Next 30 days: · • 28 Dec · You return Karim's loan … | Page: EMI |

## Mess & meals

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| mess er meal rate koto? | মেসের মিল রেট কত? | what's the meal rate in my mess? | Answer | Basa December · mess summary · Meal rate: ৳300 (৳2,100 bazar ÷ 7 meals) · Rafi: 4 meals, cost ৳1,200, put in ৳1,400 → gets back ৳2… | Answer from the guide |
| aj Rafi 2, Sabbir 3 meal | আজ Rafi ২, Sabbir ৩ মিল | meals today: Rafi 2, Sabbir 3 | Preview | Type: Meals · Date: 2026-12-15 · Mess: Basa December · Rafi: 0 → 2 meals (month 6) · Sabbir: 0 → 3 meals (month 6) | Page: Mess & meals |
| mess e aj 650 takar bazar korlo Sabbir | মেসে আজ ৬৫০ টাকার বাজার করল Sabbir | Sabbir bought 650 of groceries for the mess today | Preview | Type: Project cost · Amount: ৳650 · Date: 2026-12-15 · Project: Basa December · Category: Bazar · Item: Bazar · Paid by: Sabbir… | Page: Mess & meals |

## Agent & voice

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| tumi ki ki paro? | তুমি কী কী পারো? | what can you do? | Answer | I can add, change and delete anything in MoTa. I always show a preview first and save only when you confirm. I remember what yo… | Answer |
| voice e kivabe likhbo? | ভয়েসে কীভাবে লিখব? | how do I write with my voice? | Answer from the guide | Write or say it in your own words, and MoTa does it. | Answer from the guide |
| Banglay uttor dao | বাংলায় উত্তর দাও | answer me in Bangla | Page | I opened Language. | Page: Language |

## Agent mode

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| Agent mode on koro | এজেন্ট মোড চালু করো | turn on Agent mode | Answer from the guide | The agent looks through your entries to answer bigger questions. · More → Settings → Agent mode | Answer from the guide |
| ei mashe eto khoroch keno holo? | এই মাসে এত খরচ কেন হলো? | why did so much go this month? | Looked up in Agent mode | Reads your entries, then answers | Looked up in Agent mode |
| Agent mode e ki amar hisab Google e jay? | এজেন্ট মোডে কি আমার হিসাব গুগলে যায়? | does Agent mode send my entries to Google? | Answer from the guide | The agent looks through your entries to answer bigger questions. · More → Settings → Agent mode | Answer from the guide |

## Live rooms

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| ekta live room khulo | একটা লাইভ রুম খোলো | open a live room | Page | I opened Live rooms. | Page: Live rooms |
| BBQ Night e 800 takar coal kinlam | BBQ Night-এ ৮০০ টাকার কয়লা কিনলাম | bought coal for 800 for BBQ Night | Form | I opened Add cost in BBQ Night with Coal, ৳800 filled in. Check it, then tap Save. | Form: Add cost in BBQ Night |
| BBQ Night e ke koto pabe? | BBQ Night-এ কে কত পাবে? | who gets how much in BBQ Night? | Page | I opened BBQ Night. | Page: BBQ Night |

## Live mess

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| live mess khulbo | লাইভ মেস খুলব | start a live mess | Page | I opened Live mess. | Page: Live mess |
| Flat 5B te aj amar 2 ta meal | Flat 5B-তে আজ আমার ২টা মিল | 2 meals for me in Flat 5B today | Page | I opened Flat 5B. | Page: Flat 5B |
| Flat 5B er bazar 900 dilam | Flat 5B-এর বাজার ৯০০ দিলাম | paid 900 for groceries in Flat 5B | Form | I opened Add cost in Flat 5B with Bazar, ৳900 filled in. Check it, then tap Save. | Form: Add cost in Flat 5B |

## Work rooms

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| work room khulo | ওয়ার্ক রুম খোলো | open work rooms | Page | I opened Work rooms. | Page: Work rooms |
| Wedding shoot e light vara 500 dilam | Wedding shoot-এ লাইট ভাড়া ৫০০ দিলাম | paid 500 to rent lights for Wedding shoot | Form | I opened Add cost in Wedding shoot with Light rent, ৳500 filled in. Check it, then tap Save. | Form: Add cost in Wedding shoot |
| Wedding shoot er advance koto baki? | Wedding shoot-এর অ্যাডভান্স কত বাকি? | how much advance is left in Wedding shoot? | Page | I opened Wedding shoot. | Page: Wedding shoot |

## Tuition

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| notun student Mim, beton 4000, mash e 12 ta class | নতুন স্টুডেন্ট মিম, বেতন ৪০০০, মাসে ১২টা ক্লাস | new student Mim, 4000 a month, 12 classes | Form | I opened New student with Mim, ৳4,000, 12 classes filled in. Check it, then tap Save. | Form: New student |
| aj Rafi ke poraisi | আজ Rafi-কে পড়াইছি | I taught Rafi today | Preview | Type: Class given · Student: Rafi · Class: Today · Count: 6 → 7 in December | Page: Rafi |
| Rafi r beton 4500 koro | Rafi-র বেতন ৪৫০০ করো | change Rafi's fee to 4500 | Form | I opened Rafi, Edit student with ৳4,500 filled in. Check it, then tap Save changes. | Form: Rafi, Edit student |

## Office claims

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| office er kaje aj cng 450 dilam, office dibe | অফিসের কাজে আজ সিএনজি ৪৫০ দিলাম, অফিস দিবে | paid 450 for a CNG for office work today, the office will pay back | Form | I opened New claim with CNG, ৳450 filled in. Check it, then tap Save. | Form: New claim / Form: Money received |
| office er kache koto pabo? | অফিসের কাছে কত পাব? | how much does the office owe me? | Answer | Office: · You lent ৳800 · ৳800 still owed to you · • 4 Dec · ৳800 · In all, Office owes you ৳800. | Page: Office claims |
| office theke Taxi r taka peyechi | অফিস থেকে Taxi-র টাকা পেয়েছি | got the Taxi money back from the office | Preview, after asking “Which date?” | Type: Loan repayment · Amount: ৳800 · Date: 2026-12-15 · Loan: To Office · Open before: ৳800 · Open after: ৳0 · Status: Marked … | Form: Money received |

## Online business

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| 1500 takay bikri korlam | ১৫০০ টাকায় বিক্রি করলাম | sold it for 1500 | Form | I opened New sale with ৳1,500 filled in. Check it, then tap Save. | Form: New sale |
| aj koto bikri holo? | আজ কত বিক্রি হলো? | how much did I sell today? | Page | I opened Online business. | Page: Online business |
| fb te boosting e 500 dilam | ফেসবুকে বুস্টিং-এ ৫০০ দিলাম | paid 500 for Facebook boosting | Form | I opened New cost with Boosting, ৳500 filled in. Check it, then tap Save. | Form: New cost |

## Tasks

| Banglish | Bangla | English | Ends with | What it says | If the AI doesn't understand |
|---|---|---|---|---|---|
| kal bikal 5 tay doctor er kache jabo | কাল বিকাল ৫টায় ডাক্তারের কাছে যাব | doctor tomorrow at 5 pm | Preview | Type: New task · Task: Doctor · When: Tomorrow, 5:00 PM | Page: Tasks |
| aj ki ki kaj ache? | আজ কী কী কাজ আছে? | what do I have to do today? | Answer | 1 open task for today: · • Bazar list · 0 of 2 steps | Page: Tasks |
| doctor er kaj ta hoye gese | ডাক্তারের কাজটা হয়ে গেছে | the doctor task is done | Preview | Type: Task done · Task: Doctor · When: Tomorrow, 5:00 PM | Page: Tasks |
