# Slothy! desktop module contracts

Browser files use deferred classic scripts and an IIFE with the named global below. Node-capable modules also export the same object through CommonJS. Use npm ci to install desktop and test dependencies. Renderer coordinates are local CSS pixels relative to the native content origin. Display IDs are strings in IPC. Rectangles everywhere are `{x,y,width,height}` unless explicitly stated. Browser code reaches Electron only through the preload bridge. The last verified app remains available outside this checkout during development.

## Ownership

| Agent | Files |
| --- | --- |
| Overlay | main.js, preload.js, display.js, display.test.js |
| Brain | pet.js, surfaces.js, clips.js, brain.test.js |
| Physics | physics.js, physics.test.js |
| Stats | stats.js, save.js, hud.js, hud.css, stats.test.js, save.test.js |
| Shop | items.json, shop.js, shop.css, shop.test.js |
| Orchestrator | config.js, renderer.js, index.html, pet.css, CONTRACTS.md, package/README/archive |

## IPC and windows

`window.petHost` exposes `linux` (boolean), `onLayout(callback)`, `onState(callback)`, `onOpenTab(callback)` (subscriptions return cleanup), `interactive(boolean)`, `shape(rectangles)`, `getData()`, and `dispatch(action)`.

| IPC channel | Payload |
| --- | --- |
| pet:layout | main → renderer `{active:boolean, displayId:string, scaleFactor:number, area:Rect}` |
| pet:state | main → renderer Save snapshot |
| pet:open-tab | main → renderer `"stats"` or `"shop"` |
| pet:interactive | renderer → main boolean, forwarded mouse support |
| pet:shape | renderer → main array of Rects, Linux native shapes |
| pet:get-data | invoke with no args → `{save, items, clips}` |
| pet:dispatch | invoke Action → `{ok:boolean, save, error?:string}` |

Main owns the store, loads items.json and optional app/assets/sloth/clips.json (missing/malformed file uses {}), validates event sender/frame; only active overlay can change state. Use native display bounds, preserve the X11 Chromium overscan if needed. Work area coordinates are relative to actual content bounds. Tray access includes Show sloth, Stats, Shop, display selection, login, quit. Main sends initial layout after loading, and state on accepted mutations. Display switching/profile changes preserve save data. Renderer combines HUD, shop, item and sloth shapes and owns mouse interest aggregation. Display module exports `layoutFor(display, contentBounds, active)`, `windowBoundsFor(display, linux)` and `clipRegions(rectangles, contentBounds)` (returns clipped integer local Rects, capped at MAX_REGIONS).

## Brain and clips

`SlothBrain.createBrain({canvas, setRect, setCapture, onPet, getPlacedSurfaces})` returns `{setLayout(layout), refreshSurfaces(), setObstacles(list), setDebug(value), snapshot(), destroy()}`. `setRect(rectOrNull, debugRects)` reports the rendered bounds for native input on X11. `setCapture(boolean)` holds input during a pet drag on platforms with forwarded mouse. `onPet()` dispatches one pet event when clicked. Brain binds canvas pointer events itself. `getPlacedSurfaces()` returns the descriptors below.

`desktop-rig.js` consumes patrol snapshots at 120 Hz and drives the renderer with `study-rig.js` and `study-art.js`. Planted claws store a surface ID and distance along that surface. Corners use adjacent segments to hold both surfaces during a transfer. The patrol smooths its navigation, while the renderer uses the most recently reported window geometry for grip placement. The live renderer uses procedural IK in every state. The clip manifest and player API below remain available for Blender exports.

`SlothSurfaces` keeps current `surface(id,start,end,angle,seconds)` and `perimeter(area)`, adds `fromPlaced(descriptors)`. Descriptor: `{id:string,start:{x,y},end:{x,y},angle:number}` (local pixels/radians); horizontal branch runs left to right, angle 0. Returned surfaces keep id, start, end, angle, length, speed, point(distance), project(point); use `kind` of floor, wall, ceiling or branch. Branches must be usable as surfaces (e.g. drag/drop snap or reachable routing); no teleporting across gaps.

`app/assets/sloth/clips.json` is keyed by safe lowercase clip name. Entries are `{fps:number,frame_count:integer,width:integer,height:integer,loop:boolean,stride_px?:number}`. Files sit beside it as `<name>.webm`. No model or WebMs are included at present. `SlothClips` exports `sanitizeClips(raw), chooseClip(clips,state), speedForClip(clip,displayWidth,fallback), createPlayer(clips)`. Player API `select(state), draw(ctx,{x,y,width,height},distance?), stop()`; draw returns boolean (false if unavailable). Clip-space stride at rendered size determines CSS pixels traveled in one loop. Use CLIP_DRAW_SIZE / clip.width scale; apply display width / 1920 to travel and playback together so gait stays synced and crossing time scales. Missing/invalid stride uses existing surface fallback. Avoid autoplay failures and retain fallback on media load errors. Use canvas alpha compositing.

## Physics

`SlothPhysics` retains `STEP, pendulum(), swing(state,acceleration,damping?,dt?), neck(root), stepNeck(points,root,down), fall(body,height,floor,dt?)`. STEP is exactly 1/120 seconds; fall returns true when settled. Add `drag(grab,anchor,pointer,sway,dt?)` (mutates grab.vx/vy and sway, returns next anchor), `gripImpulse(sway,travel,step,stride)` (mutates angular velocity on alternating release/grip), and `nearestGrip(surfaces,point,maxDistance)` (returns `{surface,point,gap}` or null). Surfaces passed to nearestGrip already exclude floor. Brain owns state transitions, sleeping and fixed-step scheduling; physics is pure/non-DOM.

## State storage and actions

The v1 wardrobe stores optional `fur`, `room`, and `looks` (defaults `Natural`, `Glade`, `[]`). Each of up to 12 looks stores `{name,equipped,dye,fur,room}`. The equipped slot map includes independent `pants` and `shoes`. Use `appearance` with a fur or room from wellness.js, `randomize`, or `save-look`, `wear-look`, `forget-look` with a name. Equipping a look checks ownership in stats.js. The local UI preference `sloth-ui-v1.size` is a percentage (70–150, default 100). The brain converts it to a display-relative scale shared by the physics frame, rig, clothing and input regions.

Save v1 snapshot/file: `{version:1,updatedAt:number,stats:{energy:number,hunger:number,affection:number,coins:number},inventory:{[itemId]:integer},placed:[{id:string,itemId:string,x:number,y:number}]}`. Stats first three range 0–100; hunger increases with time. Coins nonnegative integer. x and y are the center of one placed item as fractions 0–1 of the active work area. Item arrangement follows the sloth to the selected display. Inventory counts unplaced units only. IDs are generated by the store. Actions: `{type:"pet"|"feed"|"tick"}`, `{type:"buy",itemId}`, `{type:"place",itemId,x,y}`, `{type:"move",id,x,y}`, `{type:"remove",id}`. Buy deducts coins and adds a unit; remove puts the unit back into inventory. Invalid actions reject with readable error. Save at app.userData/sloth-save.json; atomic file replacement. Offline elapsed capped to OFFLINE_CAP_MS; use same deterministic time rules online. No per-frame saves. Main uses `openSave(file,{items,now?})` from save.js; returns `{get(),dispatch(action),flush()}`, synchronous. dispatch returns the same {ok,save,error?} object used over IPC. Subscribe to layout, state and tray events before awaiting getData. Preserve valid file on startup/invalid requests. Main schedules tick at SAVE_TICK_MS and flushes on orderly quit. Store snapshots must be detached from mutable store objects.

`SlothStats` exports `initialSave(now), normalizeSave(raw,now,items), advance(save,now), applyAction(save,action,items,makeId)`. Functions return new saves, no external mutation; applyAction throws a readable Error on invalid input. Use config defaults and rates. `SlothHud.createHud({root,dispatch})` returns `{update(save)}`; renders Stats tab, gauges, coins and Feed/Pet controls; root is a panel supplied by renderer. Initial save starts with enough coins to demonstrate one purchasable item.

## Catalog and placement

`items.json` is an array of `{id:string,name:string,description:string,price:integer,width:number,height:number,appearance:"branch"|"cushion"|"plant",surface?:{start:{x,y},end:{x,y},angle:number}}`. Dimensions in CSS px; optional surface endpoints are normalized fractions within the item's rectangle. Include at least one usable branch and two decorative choices. Catalog IDs safe lowercase with hyphens.

`SlothShop.createShop({root,stage,controls,items,dispatch,onRegionsChanged,onSurfacesChanged})` returns `{update(save,layout),getRegions(),getSurfaces(),isEditing(),cancel()}`. Root is Shop tab, stage is positioned behind canvas for placed items and receives placement events when editing, controls is a separate UI container for confirm/cancel. getRegions returns visible placed-item and edit UI Rects, including workArea for capture only during editing if needed. getSurfaces returns committed Descriptors only. Edit supports preview from inventory and moving/removing an existing item; explicit confirm commits place/move, cancel never dispatches changes. Keep edit controls reachable after switching tabs or navigating the screen; cancel when overlay deactivates. onRegionsChanged lets renderer refresh native shapes, onSurfacesChanged lets controller rebuild surface cache. Keep all layout/style local to shop files.

## Config

`SlothConfig` from config.js exports the constants defined there. Movement timing in seconds, rates per hour, timestamps in milliseconds, dimensions in CSS pixels. Do not edit config or this contract in an agent-owned pass. Report requests to the orchestrator.

## Window-aware patrol

`SlothPose.poseFor(n,d,clip)` returns two matrix rows `[[a,c,tx],[b,d,ty]]`.
Optional clip metadata `rendered_back`, `rendered_forward` and `contact` accepts
two-number arrays or `{x,y}` objects in image coordinates. If omitted, config
provides a canonical basis and contact. The clip producer and existing asset
schema remain compatible.

Surface geometry uses `n` for the free-space normal and `d` for the positive
tangent. `SlothPatrol.createPatrol(options)` owns deterministic transitions;
its modes are DESKTOP, URGENT_CLIMB, DROP, WINDOW and RETURN. A separate state
tracks travel, turn, alert, pause, land, held or fall.

Layout also carries `display` and `patrol` Rects. `obstacles:update` sends an
array of local DIP Rects with `id` and `foreground`; `obstacles:panel` reports
the open Shop bounds or null, and `obstacles:fake` reports a dragged/resized
debug Rect. `pet:debug` sends `{fake,fullscreen,surfaces,rect}`.

## Natural history revision (supersedes earlier ownership and conflicting descriptions)

Renderer modules use classic browser IIFEs and adapt to the current display dimensions.

| Owner | Files |
| --- | --- |
| Coat | coat.js only |
| Motion | study-rig.js, desktop-rig.js, desktop-rig.test.js, patrol.js, patrol.test.js |
| Items | items.json, shop.js, shop.css, shop.test.js |
| State | stats.js, stats.test.js, save.js, save.test.js, hud.js, hud.css |
| Orchestrator | all other files, including head, clothes drawing, scheduling, shell and tests |

The existing IPC, config.js exports, clip manifest and states above apply. Config values live in config.js including 120 Hz physics, 30 Hz draw, CORNER_SECONDS 2.4, URGENT_MULT 1.3, GRAB_DISTANCE 80, SLEEP_MS 11000. UI colors use ivory #fffaf0, ink #392f26, muted brown #75563d and fern #3e6353. Keep CSS scoped.

Save v1 adds equipped:{hat?:string,scarf?:string} containing owned item IDs. Inventory counts unequipped units. Use actions {type:"equip",itemId} and {type:"unequip",slot:"hat"|"scarf"}. Swap returns previous item. Place rejects wearables. Items with optional slot:"hat"|"scarf" use IDs felt-hat and knit-scarf, matching appearance field, price 10 each, catalog dimensions required. Buy then Wear or Remove via shop, with both simultaneously possible. Save.placed entries and place/move actions can include optional rotation, degrees clockwise in [-45,45], default zero, omit zero on disk. Invalid action values rejected. Keep older saves and tests compatible. Rotated surfaces return exact transformed endpoints and angle in radians, x/y in overlay CSS pixels. Keep the branch surface against the underside. Shop API includes isPlacing() and setEditMode(bool).

Motion keeps createDesktopRig().step(view,dt,options) and result {rig,d,n,point,toWorld}. SCALE between .46 and .53 CSS px/unit. Local +x is forward, +y is dorsal (away from surface), grip line at y=0. Existing spine[0..5], limbs and joint fields retained. Target pelvis to upper spine ~96-106 units, hips about x=-55, shoulders about x=42, head center spine[5] about x=94. Coat extends ~39 units beyond hips and shoulders, ~49 units dorsal and ~40 ventral from torso axis, head radii 37x34. Belly close to support on flat ground (spine y~42-50), hanging depth ~110, arms longer than legs. Wrist target offset from contact 12 units. Keep contact normal, point and handAngle. Rig.view provides breath [-1,1], blink, yawn, curl [0,1], yaw radians (0 frontal, positive toward local forward, default ~0.55), pitch radians, activity string. Options carry cursor in world CSS, pleased, reducedMotion and optional stats. Preserve one-at-a-time grips through turns. Patrol owns pauses, sleep (state 'sleep'), gesture timing as needed. Motion handles waking via optional patrol.wake(now) for petting, plus grabbing. Free to extend snapshot for internal use. Retain deterministic testing and existing APIs.

Orchestrator draws far limbs, torso, neck and scarf, near limbs, face and hat, then debug. SlothCoat.drawLimb(ctx,limb,options) covers anatomy, fur and three hooked claws. SlothCoat.drawBody(ctx,rig,options) covers torso, neck up to head, chest, dorsal patch, fur, lighting. Options = {d,n,time,reducedMotion,pleased,equipped,debug,state,kind} in a canvas transformed to rig coordinates with axes d,n. Lighting from screen upper left. Use deterministic dense textured fur with stable sampling, cache where appropriate. No external assets. SlothPortrait.draw(ctx,rig,options) and SlothPortrait.scarf(ctx,rig,options) belong to orchestrator.

## Physics and behavior revision (supersedes earlier ownership)

The orchestrator owns physics.js (SlothPhysics.createWorld, math, simulation and interpolated snapshots), patrol.js (internal route requests), config.js, surfaces.js, pet.js, renderer.js, index.html, main process, integration tests and docs. Physics modules include the existing route, contact and skeletal solvers. Only the world steps these modules in the app. All artwork is read-only. Positions in CSS px, time in seconds, fixed sim 120 Hz. No external dependencies. All added browser modules also export CommonJS.

- Behavior owns behavior.js, behavior.test.js, stats.js, stats.test.js, hud.js and hud.css. SlothBehavior.createBehavior({random, save}) returns {step(dt,context), signal(type,point), snapshot()}. Context {save,kind,mode,cursor,items,held,turning}, items array of {id,itemId,x,y} center points in world space, kind is edge.kind. Signals pet, hand, feed, approach, item, sound, wake. Step and snapshot return {activity, progress, drives, reason, traits, quirks, target, speedFactor, whistle, weekly}. Progress 0..1 for current action. Drives flat numeric object 0..1. speedFactor .65..1. whistle one-shot. weekly boolean requests descent, use dig when on floor then request return via weekly='return'. Traits as requested, quirks {hand:'left'|'right',blinkRate:1,hold:3,perch,plush,nap}. Settings via save.settings {personality:'Curious' by default, sound:false, weekly:false, weather:'mild', baby:true}, validation + HUD. HUD returns update(save) and live(snapshot) for drive meters. Config TIME_SCALE=120. Behavior chooses pauses and travel via activity 'move', cues visible first minute. Timings in real seconds. Manage energy/hunger etc from stats and live drives. Handle sleep, feed, reactions, idle, etc; orchestrator handles audio, targets and movement direction.
- Rig owns desktop-rig.js, study-rig.js, desktop-rig.test.js. These are physics internals. Existing step(view,dt,options) extended with options.intent (behavior snapshot above plus gaze target already converted by driver as needed; target is world space), options.gait {index:0..3, phase:0..1, moving:boolean} from world. index is limb index directly [0,1,2,3], phase spans 2.6s incl settle. options.intent absent means standalone solver for old tests. Keep existing API, return rig with limb.hook (0..1), limb.load (0..1), rig.view including activity, progress, blink, yaw, pitch, curl, yawn, breath, profile, eyeLead (-1..1), chew (0..1). Implement pinned contacts, hand choreography and pose requests for all actions, tight curl, follow-through, world-up face handled by world. Handle reversals and gates so one move at a time. Avoid limb snaps, grip drift. Constants from config.js BODY_LENGTH=105, STEP_SECONDS=2.6, TREE_BLPS=.062, GROUND_BLPS=.036. Per step distance 8-15 px. World uses patrol view, will smooth basis and provide exact edge normals and d,n. Keep existing tests using options absent runnable.
- Art owns portrait.js, coat.js and study-art.js. Draw only. Use rig.view fields above plus world-provided rig.view.roll (world radians, face follows the body through inversion), hatLag, scarfLag, furLag (all radians), limb.hook/load. Draw visible unhook/hook, fur/garment secondary motion, leaf carried to mouth by preferred forepaw, tongue/chews/sniff/nose twitch & soft expressive reactions, soft toy snuggle on cling. Options.intent available. No physics writes or independent roll. Preserve debug overlay skeleton.
- Items owns shop.js, shop.css, shop.test.js, items.json and item-physics.js (SlothItemPhysics module of SlothPhysics). Add two soft plush choices 'moss-plush','honey-plush' and warm spot 'sun-patch'. Gravity, collision, friction for loose items. Branches and light are fixed mounts. Save requested positions as before, simulate displayed loose items to settled positions and expose world centers via shop.getTargets() => [{id,itemId,x,y}]. Keep rotation/editing/confirm compatible. Do not dispatch every frame.
- Physics reviewer is read-only. No shared edits. No agents run app, install packages or spawn agents.

Shared activities: move, look, blink, yawn, nod, curl, sleep, wake, stretch, reach, idleReach, happy, shy, sniff, scratch, rake, lick, feed, bask, cling, dig. Reach progress 0-.12 gaze, .12-.46 extend, .46-.65 hold, .65-1 retract (16 seconds), feed reach .0-.25, pull to mouth .25-.55, chew .55-.8, retract .8-1. For hand choice left = near front index 3, right = far front index 1. Keep earlier config and IPC. Dispatch validated settings via existing action IPC. No changes outside assigned files.

## Bubble revision
The portrait lives in the upper-left. Existing action IPC stays the same.
- Contextual editing owns shop.js, shop.css, shop.test.js, stats.js, stats.test.js, save.test.js only. Keep existing API, support flip, duplicate, delete, rotate, Done, cancel, undo and redo for placement operations. Add shop.undo(), redo(), canUndo(), canRedo() and optional callback onDone() on createShop options to close editing. Keep toolbar near object and visible during placement. Allow dragging an owned item from the panel into the scene. Keep existing IDs. Use saved inventory and valid transactions for duplicates. Label wardrobe, habitat and placed groups using CSS classes (on h3s and matching lists) .group-clothes .group-items .group-build respectively for controller to filter via CSS. All hit areas >=44px. Existing Stats settings schema stays, I store UI prefs in renderer localStorage. No app runs, no installs, no commits, no unrelated edits.
- Reveal state owns reveal.js and reveal.test.js only, classic browser SlothReveal and CommonJS. createReveal() returns {update(now,event),nextAt(),snapshot()}. Event is a full sample {point:{x,y}|null,center:{x,y},rects:[{x,y,width,height}],width,height,editing,dragging,focused,dialog,pinned,always,blurred,touch,reduced,radius,command}, booleans, command optional 'toggle'|'show'|'hide'|'escape'|'outside'|'focus'. Touch auto timeout. update and snapshot return {state,shown,interactive,near,revealRadius,hideRadius} with shown for revealing/visible/grace/pinned, interactive for same. near for glow, only with nearby cursor. nextAt returns absolute ms deadline or Infinity. export constants via SlothReveal.defaults {REVEAL_RADIUS_PX:140,HIDE_RADIUS_PX:190,DWELL_MS:100,GRACE_MS:900,FADE_MS:200,TOUCH_IDLE_MS:8000}. Use same tests and rules as attachment. No app runs, no installs, no commits, no unrelated edits.

## Prestige revision (supersedes earlier UI)
Retain classic CSP-safe browser globals and existing IPC.
* Economy owns stats.js, save.js, economy.js, stats.test.js, save.test.js, economy.test.js. Active seconds via store.presence(seconds) called by main every 15s, returns save if changed. No offline income. save.economy {checkins,seconds,bonus,streak} (seconds toward next check-in, bonus bool). save.dna {seed,traits,score,tier,born,generation} seed hex from crypto.randomBytes, born ms, score 0-100, tier Common/Rare/Epic/Mythic, traits object 0-100 lowercase calmness, grumpiness, sleepiness, boujee, clumsiness, affection, curiosity, stubbornness, playfulness, charisma. Keep save v1. Equipment slots hat,scarf,eyes,held,habitat,aura. Actions pet,feed as before; groom,nap free. Reset replaces adopt via {type:'rebirth',seed:save.dna.seed,confirmed:true} cost 3000. Checksum for tamper detection. Keep legacy migration. Leave config.js to orchestrator.
* Boutique owns boutique.js boutique.css items.json shop.js shop.css shop.test.js. SlothBoutique.create({root,items,dispatch,preview}) returns {update(save),clear()}. preview(item or null) previews wearable slot live, clear resets preview. Equip via existing actions. Filter wearables OUT of existing Shop which handles nonwearable furniture, build. Flat catalog same schemas incl appearance, dimensions, rarity and slot. IDs and slots: felt-hat hat, knit-scarf scarf, leaf-bow hat, headphones hat, crown hat, glasses eyes, coffee held, velvet-hammock habitat, halo aura, aurora aura. Use SlothAccessories.icon(item) returns HTMLCanvasElement. Unique scoped styling, fit 344px inner width.
* Accessories owns accessories.js only. SlothAccessories.icon(item) creates 100x80 canvas. SlothAccessories.draw(ctx,rig,options,layer) where layer 'back' or 'front', local rig space as study-art.js, options.equipped per catalog IDs above. Existing felt-hat and knit-scarf already drawn live by portrait.js, provide icons only for those. Detailed natural original procedural accessory layers. Optional drop-in image override via item.sprite local paths. Orchestrator adds hooks and sets CSP.
* Care owns care.js care.css hud.js hud.css behavior.js behavior.test.js. SlothCare.create({root,dnaRoot,dispatch}) returns {update(save),live(intent)}. New care panel and DNA including reset dialog role=dialog hidden attr when inactive, cool-down rings, thoughts, progress. Existing hud stays under Stats, remove personality selector (DNA permanent), retain other settings. Map traits to selection of EXISTING gestures only, keep animations same. mind.signal('groom'|'nap'|'idle'|'presence') handled; idle is signaled once after five minutes by orchestrator. No new animations. Keep prior tests.
* Orchestrator handles all other files. Panel white #fff, ink #203f36, emerald #21654f, mist #edf6f0, gold #98651c, borders #dce9e2. Buttons min 44px.

## Low-maintenance care and wardrobe

The v1 save keeps `wellness` with `{moment,settleAt,activeSeconds,phase,recoveringUntil,bond}` and the top-level `dye` name. A moment is null or one of `brush`, `cloth`, `water`, `medicine`. Both deadline fields use UTC milliseconds. The presence heartbeat advances the fractional seconds and rotation index even when daily coin earnings have reached the cap. Offline time can finish a moment or recovery and never starts one. Old dirt and illness fields normalize to at most one moment.

The existing `pet:dispatch` action `{type:'tend',tool}` consumes the current moment once. A clean-coat brush uses `{type:'groom'}`. Ordinary care earns bond on the first shared action per UTC day. Completing a moment earns one bond with no additional daily bond on that same action. The free Harbor tee uses the normal buy/equip actions, with one free copy per collection. The browser preview simulates each tool on demand with temporary state.

A `pet:state` notification supplies the save and a second boolean argument. The flag is true on backup import or Recovery Code restore. The renderer rebuilds the sloth’s live behavior on a restore, including when the restored Sloth ID matches the current one. Notes actions may supply `slothId` to reject delayed drafts after a profile switch.

## Distribution interfaces

Distribution changes stay local until the owner authorizes a beta push. The app remains runnable from source. The trust root, endpoint configuration, Electron main process, preload, save code, privacy/reporting UI and native modules belong to the shell. Downloaded content never contains a Node module, preload, main process code, or telemetry code. No private signing material or live service credentials belong in the workspace.

### Packaging

Use electron-builder. User-facing branding is Slothy! with Slothy installer and application filenames. Electron retains the Sloth Desktop Pet profile directory. App ID is `com.slothdesktop.pet`. Include renderer assets in the app archive and unpack the platform executable/native libraries from `get-windows` for Windows and macOS. Its absence degrades to desktop patrol. Local commands are `npm run dist:linux`, `npm run dist:win`, `npm run dist:mac`, and `npm run pack`. Artifacts go in ignored `dist/`. The build includes optional public configuration `release-public.json` at the application root, with production values provided by release CI. It contains `{publicKey, feedUrl, reportUrl, channel}`. Empty strings disable remote features. The release workflow runs native jobs on version tags and via manual dispatch. Stable publication stays owner-controlled.

### Content and updates

The content producer and loader share a fixed allowlist of renderer files. The envelope is JSON `{manifest, signature, files}`. Manifest is `{contentVersion,minShellVersion,maxShellVersion,buildDate,files}` where files maps relative POSIX paths to SHA-256 hex strings. The detached signature is base64 Ed25519 over the canonical manifest bytes. Envelope files map paths to base64 bytes. Verify signatures, required paths, and all file hashes before writing any content. Use bounded reads, same-origin HTTPS and no redirects. The shell supplies its versions and trust root. No key is built in until the owner supplies a public key.

`content-update.js` exposes `openContentStore({root,bundledPath,shellVersion,bundledVersion,publicKey})`. It returns `{select(), stage(envelope), activate(version), accept(), rollback(), reject(version)}`. `select()` returns `{version,path,pending}`; stage returns the staged version. activate and accept atomically manage the pointer and last-known-good. Initial shell is the fallback. An unaccepted activation rolls back on shell startup. A rejected version stays blocked until the feed offers something newer.

`release-updates.js` exposes `createUpdates({configuration,appVersion,profilePath,content,onStatus,onContentReady,autoUpdater,isPackaged,platform,execPath})`. It returns `{check(),restart(),close()}`. Checks signed remote policy, HTTPS, channel, rollout, compatibility and downloaded sizes. `onContentReady(version)` is called after staging. `onStatus({message,shellReady?,minimum?,contentVersion?})` informs the shell. Signed feed payload includes `{channel,issuedAt,expiresAt,rollout,disabled,minimumShellVersion?,minimumReason?,content?:{version,url},shell?:{version,sha256?,fileName?}}`. On supported platforms shell updater only enables when its metadata and publisher trust are configured and packaged. Linux update must bind the downloaded AppImage to the digest in signed policy. All features default to off without configuration. The root agent owns Electron lifecycle, idle gating, and behavior checkpoint IPC.

### Problem reports

`problem-reports.js` exposes `createReports({directory,endpoint,diagnostics,onStatus,fetchImpl})` returning `{status(),prepare(input),submit(input),setAutomatic(enabled),capture(error),retry(),close()}`. Main owns app-specific diagnostics, capture, explicit screenshot review and backup picker. A report can include explicit description, reviewed screenshot, selected diagnostics and an explicitly chosen backup. Automatic reports use redacted error details and start disabled. The backend validates and bounds requests, rate-limits and deduplicates them, stores pending delivery state, supports email or server-side webhook plus GitHub issue, and supports a weekly digest. Server credentials stay server-side. Default endpoint is empty.

### Original distribution ownership

Release packaging owns package.json, package-lock.json, electron-builder.yml, release-public.json, .github/workflows/release.yml, packaging assets and release packaging documentation. Content bundle owns content-update.js, its unit tests, content pack command and content protocol documentation. Update feeds owns release-updates.js, its unit tests and update policy documentation. Reporting owns problem-reports.js, its unit tests, reporting server and delivery documentation. Trust owns THIRD_PARTY_LICENSES.md, the legal drafts, landing page and the site build command. Root owns integration, testing commands, frontend wiring, release preview assets, README, and changes to this contract.

### Release review

Keep existing module exports, IPC names, and the v1 portable save format. There are no new runtime modules. A later write must never replace a newer journal record with stale memory. A damaged modern profile must enter recovery if no verified state survives. Only migrate an original legacy profile once. An interrupted update must leave a verified fallback available. The website root is the Slothy! desktop download page. The limited preview belongs under `demo/`. Derive the public base URL from GitHub Pages.

Parallel reviewers have read-only scopes for native packaging, asset provenance, and desktop behavior. They report findings to the integrator. The integrator owns edits, tests, builds, commits and any approved deployment.
