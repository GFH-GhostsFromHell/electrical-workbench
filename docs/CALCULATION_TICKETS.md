# Calculation tickets

A person or AI Assist can question a calculator's result. The report reaches the developers as a numbered ticket (CT-1, CT-2…) with the reasoning behind it.
A ticket is a report. It is not a finding that a calculation is wrong, it changes no calculation, and AI reasoning in it is unverified.

## How it works
1. **Report a questionable result** is on every calculation module. It asks what looks wrong and why, what was expected, and what that is based on.
2. AI Assist looks at each new result. It flags a result that cannot be right (NaN, Infinity, a negative size or current), and the disagreements its Review already finds. It writes the reasoning. A reply from the Internal or External AI can be attached as reasoning.
3. The person sees everything that will be sent, then sends it. **AI Assist never sends a ticket by itself.** Many disagreements are a mistyped input, and the app promises that nothing leaves the device without a choice.
4. The server stores the ticket, then emails a notice to the support address. If the email fails, the ticket is still there.
5. Administrators work through tickets at Account management → Calculation tickets: New, Reviewing, Confirmed defect, Fixed, Not a defect, with a note. Tickets with the same calculator, inputs and result are counted together.

Offline or signed out, a ticket waits on the device (up to 20) and is sent later. The app gives each ticket its ID, so sending twice makes one ticket. The phone apps keep it under the account that wrote it. On the website and in the Windows app it goes with whoever is signed in when it is sent.

## What a ticket holds
Account name, calculator, page, app and version, the person's words, AI reasoning, inputs and results. Labels that suggest a name, project, address or note are left out, as in AI Assist. Quotes, safety records, timesheets, job records and pay send the person's words only. Limit: 30 tickets a day for each account.

Tickets are not posted to GitHub: the repository is public, and a ticket has an account name in it.

## How long tickets are kept
The owner chose six months (2026-12-28). `CalculationTicketRetention` runs daily at 04:15 UTC:
- It deletes a ticket six months after it was closed as Fixed or Not a defect. Editing a closed ticket keeps the date; reopening it clears the date. Open tickets stay, whatever their age.
- It deletes the tickets of an account that no longer exists, usually within a day.
- The administrator list shows the date each closed ticket goes.
- The emailed notice in the support mailbox is a separate copy. Nothing removes it automatically, so include it when handling a deletion request.

## Where the code is
| Part | File |
| --- | --- |
| Shared form, checks and waiting list | `calculation-flag.js`, loaded by `ai-assist.js` |
| Server and storage | `CalculationTicketResource.java`, table `calculation_ticket` |
| Administrator list | `account-management.html`, `account-management.js` |
| Android | `CalculationTickets.kt`: `FlagResult` under a native result, `TicketBridge` for packaged worksheets |
| iPhone | `CalculationTickets.swift`: `FlagResultButton`, and the `ewbTicket` handler in `PortalBrowser.swift` |
| Windows | One allowed route in `OnlinePolicy.cs` |

**Adding a calculator:** a page with AI Assist needs nothing. A page without it adds `<script src="/calculation-flag.js" defer></script>`, with `data-context="none"` if it holds personal or customer records, or `data-button="none"` if it places its own `data-flag-open` button. A native screen adds `FlagResult` or `FlagResultButton`. `calculation-flag.test.cjs` fails until one of these is there.

## iPhone release branch
The App Store edition is built from its own branch, which packs the worksheets with `scripts/prepare-ios-worksheets.py`. When main is merged into it, add `calculation-flag.js` to `ASSETS` there. `docs/ios-packed-files.json` already lists it, so the parity check fails on that branch until this is done. Without the file the report button stays hidden and the worksheets still work.

## Not covered
- The Electrician's Calculator page allows no other script, so it links to the support page, which opens the same form without inputs.
- The lightning tracker, equipment checks, news, Find a Part, troubleshooting and the saved-work report calculate nothing to question.
- The retired JavaFX app.
- The person is not told when a ticket is closed.
