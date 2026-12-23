# %fetch

Retrieves third-party web content on the client's behalf. Supersedes `%metagrab`, and retires `%dumb-proxy`.

A browser cannot fetch an arbitrary third-party URL itself — the target does not send CORS headers — so the ship fetches on the client's behalf. `%fetch` always hands back **its own structured JSON**, never the upstream response: anything served from the ship's origin runs with the user's session there, so relaying third-party bodies and headers from it is a trust boundary we chose not to cross. One agent, one binding, mode in the path.

## concept: modes

A **mode** is what the caller wants back from the same URL. It is part of the cache key, because the same URL means different things in different modes.

| Mode | Behaviour | Cached |
|------|-----------|--------|
| `%meta` | Issues its own `HEAD` (escalating to `GET` for html), parses the body via `/lib/metagrab`, returns JSON metadata. | yes, `~m5` |
| `%image` | Issues a plain `GET` carrying nothing of the caller's, follows up to 5 redirects through the address guard, and returns the body only if it is a raster image (`png`, `jpeg`, `gif`, `webp`, `avif`) of at most 10MiB, under headers it sets itself. | no |

New modes follow the same shape: fetch, then check or parse, and return content `%fetch` vouches for. oEmbed is next (for providers like Twitter that the client cannot reach because of CORS), fetched from an allowlisted set of providers.

**Why there is no raw mode.** `%dumb-proxy` relayed upstream responses mostly as-is, and no client used it. A general relay serves attacker-choosable content from the ship's origin, which is a long tail of hazards: cookies set on the ship, scripts running as the ship, HSTS pinning, the caller's credentials and network identity forwarded upstream, redirects bouncing the browser. Each is closable, but the next always appears. A mode that parses and re-emits needs none of that, and neither does `%image`: no caller header goes upstream, no upstream header comes back, and only types that cannot run script are returned.

`%image` exists for web uploads of pasted image links (TLON-6047): when a host sends no CORS headers, the browser cannot read the bytes to resize and upload them, so it reads them from the ship instead.

## endpoints

```
/apps/groups/~/fetch/meta/[@uw-url]   %meta
/apps/groups/~/fetch/image/[@uw-url]  %image
```

The target is an `@uw`-encoded URL string, as it was for `%metagrab`.

The legacy binding is also served, so that clients which have not moved to `/fetch` keep working:

```
/apps/groups/~/metagrab/[@uw-url]     -> %meta
```

The client itself still calls `/metagrab` (`base.metagrab` in the request registry), because that path works on desks before and after `%fetch`; moving it to `/fetch/meta` needs a guarded registry entry. The binding can be dropped once no client uses it; only its `%connect` card in `+on-init` and one line of route dispatch in `+on-poke` change.

`/apps/groups/~/proxy` is not bound by `%fetch`. It stays with the suspended `%dumb-proxy`, so requests there fail.

`%image` answers `200` with the bytes and exactly `content-type` (the bare upstream media type), `x-content-type-options: nosniff` and `content-security-policy: sandbox`. Refusals: `400` for a guarded target or redirect hop, `415` for any other type (SVG included: it is a document that can run script), `413` over 10MiB, `502` for an upstream failure, non-200, or too many redirects. Like `%meta`, it is GET only.

`%meta` responses are JSON: `fetched_at`, `status`, and a `result` whose shape depends on the status. A `%200` carries either `{type: 'page', ...buckets}` or `{type: 'file', mime, size}`. See `+give-response`.

## state model

```hoon
+$  mode    ?(%meta)
+$  target  [=mode url=@t]
+$  state-0
  $:  %0
      cache=(map target response)  ::  cached results
      await=(jug target @ta)       ::  pending, w/ response targets
      trail=(jug @t @t)            ::  redirection trail for policy
  ==
```

`%fetch` is a new agent rather than a renamed one, so it starts at `state-0` with nothing to migrate. Inheriting `%metagrab`'s cache would have bought nothing: it is disposable by construction, and `+on-load` clears `cache` and `trail` anyway rather than reasoning about staleness across an upgrade.

`await` maps a target to the set of eyre request ids waiting on it, so that N concurrent callers for the same URL produce one upstream request.

## invariants

**Redirects are resolved here, not by iris.** `+fetch` passes `redirects=0`, so `%meta` follows `Location` itself. This is what makes loop detection possible, and the cost is the bookkeeping in `+on-arvo`. The `[trail 1]`–`[trail 6]` markers in the comment above `+on-poke` carry a proof that no redirect loop can occur, and the marked lines in `+on-poke` and `+on-arvo` are what the proof rests on. **Do not move or drop those lines without re-reading the proof** — two of them exist specifically to stop cache poisoning from two separate trails forming a loop between them.

**The origin URL rides in a header.** `original-url` is set on the first request of a trail and preserved across redirects, so `+on-arvo` can find the trail a response belongs to. It is how `trail` stays keyed by origin rather than by hop.

## address guard

`+unsafe-target` refuses a URL before any request is issued, and again on each redirect hop (cached hops included) so that a redirect is not a way around it. A refused target is answered with a `400`; the client treats that as a refusal and does not send the URL to the hosted preview fallback. It rejects:

- IPv4 literals in `0/8`, `10/8`, `100.64/10` (shared address space: CGNAT, Tailscale), `127/8`, `169.254/16`, `172.16/12`, `192.168/16`, `198.18/15`, and everything from `224.0.0.0` up
- hostnames in a local-only TLD (`localhost`, `internal`, `local`)

**This raises the floor; it is not a boundary.** A public hostname that *resolves* to a private address still gets through, because resolution happens in the runtime and we never see the result. Closing that would need either a resolver in Hoon or runtime support for pinning the resolved address. It matters most for self-hosted ships, which sit on a LAN with things worth reaching.

`%metagrab` and `%dumb-proxy` had no guard at all, so this is strictly better than what it replaces — but it is not the whole job.

## authentication

`+on-poke` opens with `?> =(our src):bowl`, inherited from both predecessors, and that is the access gate — it just doesn't look like one.

Eyre's `+deal-as` (`sys/vane/eyre.hoon`) pokes the bound agent as **the session identity's ship**, not as `our`:

```hoon
=/  from=@p
  ?@  identity  identity
  ?+(-.identity who.identity %ours our)
```

An authenticated local session resolves to `%ours` and therefore to `our`. A guest session resolves to something else — eyre deliberately makes sure a guest identity is never `our`, to prevent escalation. So `?> =(our src):bowl` nacks for any unauthenticated caller, the poke returns a `%coup`, and eyre answers 500.

Two practical consequences:

- **These endpoints are not open to the world.** The lack of an `authenticated.request` check is not the whole story.
- **You cannot smoke-test them with a plain `curl`.** An unauthenticated request produces a bare 500 and *no trace anywhere* — `+handle-gall-error` receives the crash tang but discards it, because by then it cannot find the connection state. Verifying by hand needs a logged-in session; otherwise every request looks like an agent bug.

## limits

There is no request timeout: iris's `outbound-config` only has `redirects` and `retries`, so we cannot set one even though we would like to. This is inherited from both predecessors.

`redirects` does matter. Iris follows 301, 303 and 307 itself while redirects remain, and it does so without our address guard, so both modes send `redirects=0`, follow redirects themselves, and check every hop.

`%image` holds the whole body in one event, so each fetch writes it to the event log. The 10MiB cap bounds that, but it is a cost per paste, not free.

## what this agent is not

`%fetch` is **not** the outbound half of the hook layer, and the two should not be merged later despite both being "the ship makes an HTTP request." They have opposite requirements:

| | `%fetch` | hook layer outbound |
|---|---|---|
| talks to | arbitrary untrusted URLs | our own services |
| auth | none | per-ship credential |
| needs | address guard, caching | retry queue, idempotency keys |
| on failure | return an error to the caller | must not silently drop |

The header comment on `app/fetch.hoon` says this too, deliberately, because the agent's name invites the merge.
