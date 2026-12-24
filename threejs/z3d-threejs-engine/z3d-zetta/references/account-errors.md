# Account, plans, credits and errors

## Connecting

- `z3d connect zetta`: the browser way. It opens zetta3d.ai's connect page; the person signs in
  and clicks Connect. The sign-in lasts 30 days and is kept in the system keychain (or a
  private file on Linux). Only the person does this.
- `z3d connect zetta --api-key`: for a computer without a browser. The person makes a key on
  zetta3d.ai (Profile › API keys) and pipes it in, or sets `ZETTA_API_KEY`, which wins over a
  saved sign-in and is never written down.
- `z3d disconnect zetta`: forgets the sign-in on this computer.
- `z3d connections`: what the engine is connected to; `--check` also tries each connection.
- `z3d zetta status`: who, which plan, and whether it works.

With an API key, generating, refining, pictures, the library, pipeline runs and the balance
work. Managing API keys, buying, and changing the account need the browser sign-in
(API_KEY_NOT_ALLOWED otherwise).

## The account

```bash
z3d zetta account show
z3d zetta account credits
z3d zetta account usage
z3d zetta account connections
```

- `account credits`: the balance per pool, and `canSpend`. On a free account the 3D credits pay
  for Zetta N2 models only.
- `account usage`: what was charged and refunded, newest first, and where (Z3D's usage shows as
  its own).
- `account redeem <code>`: a trial code (10 days of the Basic plan, once per account): the
  person's to use.

## What's on offer

```bash
z3d zetta catalog engines
z3d zetta catalog entitlements
z3d zetta catalog pricing
```

`catalog engines` lists engines and their limits (face counts per quality and polygon type),
marking the default (n3) and the free accounts' default (n2); `--images` lists the image
engines. `catalog entitlements` says what the plan allows: `threeD.paidPlan` (false on a free
account), `threeD.engines` (`n2` true on every account), and for pictures `images.maxResolution`,
`images.freeImageLimit` and `images.freeImagesLeft` (null on a paid plan, which is unlimited).

## Plans and billing

A free account gets free credits for plain Zetta N2 models (`z3d zetta generate --engine n2`)
and 10 free pictures. Every other engine, the finishing tools, pipelines, private models, bigger
pictures and more of them need a plan. `z3d zetta billing plans` lists plans and credit packs. Buying is the person's: `z3d zetta billing checkout <plan>` prints
a link to the hosted payment page, and `z3d zetta billing portal` a link to manage the
subscription. z3d never sees card details. `z3d zetta billing subscription` shows the plan and
when it renews.

## API keys

`z3d zetta apikey list`, `z3d zetta apikey create <name>`, `z3d zetta apikey revoke <id>`. Keys
are shown once when made. Only for the person to ask for; an account has at most 10.

## Errors by exit code

| Exit | Codes | What to do |
| --- | --- | --- |
| 2 | USAGE, VALIDATION_FAILED, BUILD_PROBLEMS, FILE_NOT_FOUND, UNSUPPORTED_FILE_TYPE, INVALID_IMAGE, FILE_TOO_LARGE, MODEL_CAPABILITY_UNSUPPORTED | Fix the input; the message and `details.problems` say what |
| 3 | NOT_CONNECTED, INVALID_SESSION, INVALID_API_KEY, API_KEY_NOT_ALLOWED, LOGIN_TIMEOUT, NO_BROWSER | The person connects: `z3d connect zetta` (or with an API key) |
| 4 | PLAN_REQUIRED, PLAN_CAPABILITY_REQUIRED, MODEL_NOT_AVAILABLE, EARLY_ACCESS_REQUIRED, IMAGE_EDITING_REQUIRES_PLAN, IMAGE_4K_REQUIRES_PLAN, IMAGE_PRO_MODEL_REQUIRES_PLAN, FREE_IMAGES_USED, IMAGE_RESOLUTION_REQUIRES_PLAN | The plan doesn't allow it: tell the person (`z3d zetta billing plans`). On a free account, models go on `--engine n2`; FREE_IMAGES_USED means the 10 free pictures are used; IMAGE_RESOLUTION_REQUIRES_PLAN: leave out `--resolution` (1K). For 4K pictures on a plan without it, use 2K. IMAGE_EDITING_REQUIRES_PLAN now covers only AI texture maps |
| 5 | SPEND_NOT_CONFIRMED, SPEND_LIMIT, INSUFFICIENT_CREDITS | Price it, ask, then `--max-credits N`; not enough credits: tell the person (`z3d zetta account credits`) |
| 6 | NOT_FOUND | Wrong id, or another account's |
| 7 | JOB_LIMIT_REACHED, GEN3D_NOT_READY | Wait for a running job first (`z3d zetta asset wait <id>`) |
| 8 | RATE_LIMITED | Wait the seconds in `details.retryAfter`; many jobs at once belong in a pipeline batch |
| 9 | JOB_FAILED, RUN_FAILED | Failed and refunded; try a cleaner picture (`--remove-bg`), other options or another engine |
| 10 | WAIT_TIMEOUT | Not an error: still running; wait again |
| 11 | NETWORK_ERROR, REQUEST_TIMEOUT, SERVER_ERROR | Check the connection; try again later |

Every error is JSON on stderr when output isn't a terminal:
`{"error":{"code","message","details","hint","exitCode"}}`. The `hint` names the next command.
