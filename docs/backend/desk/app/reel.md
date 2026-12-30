# %reel: lure invites

`%reel` owns lure invite links end to end. Until TLON-6761 that was three agents — `%reel`, `%grouper` and `%bait` — talking to each other over a subscription and over Ames. From %groups 12.7.0 on they are one agent with three roles, addressed as `%reel` everywhere. `%grouper` and `%bait` remain for one release only, to hand their old state to `%reel` (see [state](#state)).

This document is not a replacement for reading the source.

## roles

| role | was | runs on | does |
| --- | --- | --- | --- |
| create | `%reel` | every ship | registers links with the provider, keeps their metadata in sync with our profile and our groups |
| redeem | `%grouper` | every ship | when the provider reports a bite, DMs the joiner and, for group links, invites them if lure joins are enabled for the group |
| serve | `%bait` | the provider (`~loshut-lonreg`; `~mug` in e2e) | mints tokens, serves `/lure` landing pages and the redeem POST, routes bites to inviters, refreshes branch.io metadata |

Every ship runs all three roles; the serve state is only populated on a provider.

## flow

```
  inviter ship                       provider ship                 browser
  %reel ── bait-describe ─────────►  %reel (serve)
        ◄── reel-confirmation ─────
                                     /lure ◄────────────────────── POST ship=~joiner
        ◄── reel-bite ─────────────
  (redeem) ── DM, group invite ──► %chat, %groups
```

The marks are unchanged: the provider still takes `bait-*` and answers with `reel-*`, but at `[civ %reel]` rather than `[civ %bait]`. The bite used to reach `%grouper` over `%reel`'s `/bites` subscription; redeem is now a function call inside the `%reel-bite` handler, and `/bites` is gone. Redeem logs malformed bite fields (an `inviterUserId` that isn't a `@p`, an `invitedGroupId` that isn't a flag) instead of crashing, so the provider's poke acks. If an inviter nacks a bite anyway, the provider logs it with `+fail` on the `/bite` wire.

The provider no longer builds `%bite-1`, which no inviter has acted on since `%bite-2`. A POST to a flag-shaped v1 path (`/lure/~host/name`) is still answered 200 with the "invite sent" page and logged, but sends nothing: ylem's hosting signup (`sendLureCaughtShip`) still POSTs these links and treats a non-2xx as a failed signup step.

## version boundary

12.7.0 is a hard boundary for lure:

- **Provider first.** Ships on 12.7.0 poke `[civ %reel]` with `bait-*`, which only a 12.7.0 provider serves. Deploy `~loshut-lonreg` before the release reaches user ships, or their link creation nacks until it does.
- **Older ships.** A ship on an older release pokes `[civ %bait]`, which a 12.7.0 provider refuses. Those ships cannot create or refresh links until they upgrade. Existing links keep serving and redeeming: the provider's served registry moved into `%reel`, and bites still go to `[inviter %reel]`.
- **Dead protocols are gone.** None of these has had a client caller for over a year (checked at v12.2.0, v12.5.0 and this head), and 12.7.0 serves none of them:
  - the cross-ship enabled ask (`grouper-ask-enabled`, `grouper-answer-enabled`), which only a client watching `/group-enabled` triggered;
  - the link check (`grouper-check-link`, `grouper-link-checked`, `/check-link/…`, `/v1/check-link/<url>`, `ted/lure-check-link`);
  - the v0 token-link protocol (`reel-want-token-link`, `reel-give-token-link`, `/token-link/…`, `/v0/outstanding-poke/…`, the `/expire` timer);
  - `/bites`, whose only subscriber was `%grouper`.

  Their marks are deleted too, along with `bait-acknowledge` and `reel-description`, which nothing referenced.
- **Clients** poke `grouper-enable` at `%reel` on 12.7.0 and at `%grouper` below it, guarded by `deskServesLureOnReel` (`LURE_ON_REEL_MIN_GROUPS_VERSION`). While the desk version is unknown, `enableGroup` tries `%reel` and falls back to `%grouper`. Released mobile builds that predate this still poke `%grouper`, which refuses on 12.7.0: enabling a group's invites fails there until the user updates. Group invites created before the upgrade are unaffected, because the enabled set is imported.

## state

`%reel` is at `state-9`: `state-8` without `open-link-requests` (it only tracked the v0 token-link protocol), plus

- `enabled-groups` (from `%grouper`);
- `served`, `served-ids` and `branch-secret` (from `%bait`).

`%grouper`'s `outstanding-pokes` is not imported: it tracked asks of the dead enabled-ask protocol.

On upgrade, `%reel` starts the new fields empty. The 8→9 step also re-sends every describe still waiting on a token to `[civ %reel]`. A describe the old code sent to the provider's `%bait` after the provider had already upgraded was nacked, and nothing would ever retry it, so its link would stay pending forever. Replaying one that did land only leaves the provider an unused token. `%grouper` and `%bait` are import-only shims for this release: each one's `on-load` runs its old migration chain and sends what it had to `%reel` as an `%import-grouper` or `%import-bait` `%noun` poke. It keeps that payload as `pending` until `%reel` acks it, and retries on the next load if `%reel` nacked. Imports are unions, so a retry is harmless. The shims refuse every poke, watch and scry.

They have to stay in the bill for this one release. An agent removed from the bill is only suspended: its new code never loads, and nothing else can read a suspended agent's state. **Delete both, and drop them from `desk.bill`, in the release after 12.7.0.**

`%bait` held the eyre bindings for `/lure` (and `/` on the provider, via `%bind-slash`). `%reel` rebinds `/lure` on load. In a `/takeover` timer event straight after, it connects every binding whose action is still `[%app %bait]` to itself; eyre replaces a binding when another agent connects the same path.

## surface

Pokes: `reel-command`, `reel-describe`, `reel-undescribe`, `reel-confirmation`, `reel-bite`, the `bait-*` marks, `grouper-enable`, `grouper-disable`, `handle-http-request`, `%bind-slash`, `%unbind-slash`, and `%noun` for `[%branch-secret @t]` and the two imports.

Authorization tightened in the merge: `grouper-enable`, `grouper-disable`, `%bind-slash`, `%unbind-slash` and the imports now require `src = our`. `%grouper` accepted enable and disable from anyone.

Scries, new under `/v1`: `/enabled/<name>` (json), `/served` and `/served/<token>` (noun), `/branch-secret` (noun). `/v0/outstanding-poke` is gone; the other `/v0` and `/v1` paths are unchanged. `ted/branch-update` reads the branch secret from `%reel`.

Watches: `/http-response/*` (eyre, allowed for guest identities — public `/lure` pages are unauthenticated) and `/v1/id-link/…`.

## known issues carried over

- `GET /lure/<token>` 404s for `@uv` tokens: the token contains dots, `parse-request-line` splits the last one off as an extension, and only the POST handler joins it back.
