**Current appearance rule.** Cuteness takes priority over anatomical realism. Get the owner's approval of any new look before building anything on it. This rule takes precedence over the original appearance priorities below.

Use the original 2D Slothy from `docs/reference/` as the model sheet. Carry its silhouette, body and limb proportions, coat, and expression into 3D. Keep the eye highlights and expression the owner liked in the 3D face.

Turn my 2D Slothy into a realistic, living 3D sloth made in Blender, inside my existing app. Realism and clothing fit are the top priorities.

FIRST, SO YOU DON'T FORGET
- Save this whole brief as docs/SLOTH_SPEC.md and my images in docs/reference/.
- Add to AGENTS.md: "Before any sloth, clothing or animation work, read docs/SLOTH_SPEC.md and docs/PROGRESS.md. Sub-agents too. Nothing visual is done until you've looked at screenshots of it."
- Keep docs/PROGRESS.md current: done, failed, next.

PROTECT WHAT I HAVE
- Read the project first. Work on a new branch.
- Keep all features, saved data, outfits and unlocks. Keep the 2D sloth until I approve the 3D one. Don't deploy.

THE SLOTH
- Same character: my face, colors, markings, expression and charm. If realism conflicts with that, ask me.
- Match the species in my art. Three-toed sloths have three claws per limb; two-toed have two in front, three behind.
- Long arms, shorter legs, small ears, loose joints, curved claws.
- Thick soft fur, parted on the belly and flowing toward the back. No plastic surfaces or seams at the limbs.
- Soft light, rim light, contact shadow, glossy eyes.
- Slow, true 3D movement: constant visible breathing, blinking, head turns toward the cursor, weight shifts, stretching, curling up to sleep. No obvious loops.

TECHNICAL RULES
- Use Blender 5.3 with Python scripts from the command line (tell me if I need to install it). Keep .blend files and export scripts in the repo.
- It must run in real time in the app. Build real-time fur (shells, fins or hair cards) and convert any cloth simulation into bones or shape keys.
- Transparent background, smooth, light on CPU and battery, paused when hidden. Measure it.
- Only use third-party models or textures licensed for commercial use, and ask first.

CLOTHING (every existing item gets a 3D version with the same ID and colors)
- Measure the model: neck, chest, belly, hips, back length, arms, legs and each foot with claws.
- Build each garment from the sloth's body in rest pose: offset it slightly, then add thickness, seams, cuffs and folds. No flat images.
- Use the same skeleton and copy the body's weights. Hide the body and fur under each garment.
- Give every garment matching breathing and squash shape keys, so nothing pokes through.
- Tops and coats cover chest, belly, back, shoulders and arms to the wrists.
- Pants have a waistband, crotch, two real legs and ankle cuffs.
- Shoes are custom-made for sloth feet and fully enclose the claws.
- Hats and glasses fit this head and ears. Layers never clip.

STAGES (wait for my approval after each)
1. Rough model: front, side, back and 3/4 renders beside my 2D art.
2. Furred, textured sloth running in the app.
3. Rig, breathing, sleeping and interactions.
4. One coat, one pair of pants and one pair of shoes.
5. All other clothing.

CHECK YOURSELF
- From stage 2, screenshot the running app from several angles: every pose, full inhale, asleep, smallest and largest size.
- Check every item and mixed outfit for poke-through.

SUB-AGENTS
A lead, plus model/fur, rig/animation, clothing, app and critic agents. The critic only reviews images and rejects anything flat, stiff, floating or clipping. One owner per file. Lock the rig before fitting clothes.

REFERENCES (read before modeling)
Sloth anatomy and fur: https://www.natureinstitute.org/article/craig-holdrege/what-does-it-mean-to-be-a-sloth
Proportions and toes: https://en.m.wikipedia.org/wiki/Sloth
Sleeping posture: https://animals.sandiegozoo.org/node/239
Baby sloth in pajamas: https://www.onegreenplanet.org/news/watch-rescued-baby-sloth-in-pajamas/
How animal measurements map to a sweater: https://www.cs.oswego.edu/~ebozak/knit/esb-patterns/dog.sweater.2008.html
Game clothing in Blender: https://raw.githubusercontent.com/el4cteo/blender-skills/main/skills/blender-clothing/SKILL.md
Rigging, fur and QA skills (community-made; ask before running scripts): https://github.com/EL4CTEO/blender-skills
Weight transfer: https://www.blender.org/manual/en/modeling/modifiers/modify/data_transfer.html
glTF export: https://docs.blender.org/manual/en/latest/addons/scene_gltf2.html
Real-time fur in three.js: https://piellardj.github.io/fur-threejs/readme
Fur technique paper: https://www.hhoppe.com/fur.pdf
Official Blender MCP (optional, ask first; it runs AI code unguarded): https://www.blender.org/lab/mcp-server/
AGENTS.md: https://developers.openai.com/codex/guides/agents-md
