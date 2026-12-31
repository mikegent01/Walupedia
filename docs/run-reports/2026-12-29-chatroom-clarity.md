# Chatroom replies: cryptic or clear, 2026-12-29

Gemma 4 12B's replies read as cryptic and random in a real chat. The chatroom prompt was a
large part of it. After a prompt fix, the same model on the same scene gives ordinary reasons
and follows the dice.

This corrects how the earlier tests were read. [2026-12-25](2026-12-25-chatroom-model-comparison.md)
scored whether a reply reacted to the player's line, and [2026-12-27](2026-12-27-model-test-chatroom.md)
gave an opinion on character voice. Neither scored whether a reply made sense.

## Result

| | Before | After |
|---|---|---|
| Regellia replies resting on a nonsense claim (screaming linen, unravelling room) | 9 of 12 | 0 of 12 |
| Coat handed over when the dice said "works, at a price" | 0 of 4 | 4 of 4 |
| "..." per reply, all 16 | 2.0 | 1.3 |

## Gemma against Qwen, both on the fixed prompt

Qwen is `qwen3.5-9b-the-defiant-fable-uncensored-heretic-neo-imatrix-max-mtp`. Same scene, lines
and dice, 16 replies each. **Gemma 4 12B was clearer and followed the dice; Qwen was faster.**

| | Gemma 4 12B | Qwen3.5 9B |
|---|---|---|
| Regellia replies resting on a nonsense claim | 0 of 12 | 5 of 12 |
| Coat handed over on "works, at a price" | 4 of 4 | 0 of 4 |
| Jack says why he is there when asked | 4 of 4 | 2 of 4 |
| Median seconds per reply | 11.0 | 6.8 |
| Average reply length, characters | 700 | 644 |

Qwen's nonsense includes a cloak that is alive and bites, and one that burns you to ash. It also
took the player's sword and drew a knife on him when the dice said his order worked.

## Cause

- No rule said a reply had to make sense; several pushed for being unusual.
- The dice result sat mid-prompt and lost to the voice instructions.
- Gemma copies its own earlier cryptic turns, and Regellia's sample line has a "..." in it.

## Change

In `assets/chatroom/chatroom-core.js`: a "make sense first" rule and a one-line reminder of a
successful roll now sit at the end of the prompt. Wording that demanded strangeness, or
something new in every line, was cut. `workflow/roleplay.html` was rebuilt from it.

## Still there

- Regellia still trembles, squeaks and whispers a lot. Her card asks for some of that.
- Gemma still scatters {coloured} words, and sometimes writes its own damage notes.
- One reply had Jack state, with no basis, that the stranger is a courier.

## Method and limits

Saved "Evil Gothamchess" room, 4 lines x 4 replies per side, temperature 0.85, no fixed seed,
dice result set by hand. The last two player lines were written or reworded for the test.
Scored by Claude, not blind. One scene. Qwen was run
later the same evening, on the fixed prompt only. Archive lookups
were left out, and the live page was not played. Two core tests (`taste`, `session`) failed
before this change and still fail. The page test
(`test-chatroom-page.mjs`) is also failing already: run side by side in two copies, the old and
new prompts gave identical results, 32 passes and 17 failures, then the same crash.

## Every reply

### "by the order of king elagabalus you two must stand down! hand me the coat this instant or face me!"

Regellia, dice: works, at a price

**Before**

1.

```text
Regellia: *shudders violently, her wide eyes bulging as she clutched the silver tray against her chest like a shield.* "Oh, but General, you simply {mustn't} shout, it's so very... so very unrefined!" *she leans in close, her voice dropping to a frantic, wet whisper.* "The King's cloak is tucked away because the shadows were hungry, and if you reach for it now, the {linen} will scream."
```

2.

```text
*Regellia’s head tilts at a sharp, unnatural angle, her wide eyes fixed on Elm as she clutched the silver tray tighter against her chest.* "Oh, but General, you simply {mustn't} shout at the staff, it's so... so very *unbecoming* of a hero!" *She lets out a tiny, breathless giggle before her voice drops to a frantic, wet whisper.* "The King's cloak is... it's being kept safe from the {filth}, and I wouldn't want any... *accidents* to happen if you try to take it by force." *She takes a stumbling step back, her knuckles white against the tray.*
```

3.

```text
*clutches the silver tray to her chest so hard her knuckles turn white* "Oh, but General, you simply {mustn't} be so loud, it's very... very rude to the King's sensibilities!" *her head tilts at a sharp, unnatural angle as she leans in, her voice dropping to a frantic, breathy whisper* "The cloak is... it's {safe}, I promise, it's tucked away where the *bad things* can't get to it." *she takes a jagged step forward, her eyes wide and unblinking, while her hand trembles near the hem of her uniform.* "If you take it now, the balance will... it will tip, and we wouldn't want a tip, would we?"
```

4.

```text
Regellia: *the tray trembles in her grip, the silver clattering against her knuckles* "Oh, but General, you simply {mustn't} shout, it's so very... {unpleasant} for the ears!" *she leans forward, her wide eyes fixed on his face as she drops her voice to a frantic, airy whisper* "The cloak is safe, it's tucked away so {neatly}, but if you take it now, the King will be... he will be so, so very sad."
```

**After**

1.

```text
Regellia: *trembles as she holds the tray a bit higher, her wide eyes fixed on your scarred face.* Oh, oh! Please don't be angry, General! I wouldn't dream of... {shivering}... keeping anything from you, I promise! *She fumbles with a bundle of heavy fabric, her fingers twitching as she forces the cloak into your hands.* Here it is, the Master's cloak, it's all yours! 

*In her haste to satisfy your demand, her hand slips, and she slams her palm against the sharp edge of the silver tray, carving a fresh, stinging line across her knuckles.*
```

2.

```text
Regellia: *Her shoulders jump as if she's been struck, her face contorting into a wide, trembling smile.* "Oh, but the King's orders are so very heavy, General, and I simply cannot have any... {disorder}... in the hallways!" *She reaches into the folds of her apron with frantic, jerky movements, pulling out a heavy, fur-lined cloak and shoving it toward your chest with enough force to knock the wind out of you.* "Here, please take it, it's all yours to keep safe!" *As she thrusts it forward, her hand slips, and the sharp edge of her serrated paring knife slices a deep, jagged line across your forearm, spilling a hot line of blood onto the floor.*

[Regellia has dealt 10 damage to Elm Goldenwalk. Elm Goldenwalk: HP 90/100]
```

3.

```text
Regellia: *The maid’s hands tremble so violently that the silver tray clatters against her apron as she reaches into a nearby cabinet.* "Oh, please don't be cross, General, I simply had to make sure the {gold|thread} wasn't ruined by... by dust!" *She fumbles with a heavy, velvet cloak and thrusts it toward his chest, her face twisting into a strained, saccharine grin.* "Here it is, I promise it's perfectly safe for you to take, I just have to... *whispers*... keep the others from touching it."

*As the heavy fabric leaves her grip, Regellia’s coordination snaps; her elbow strikes the edge of a nearby marble pedestal, sending a sharp crack through the stone and causing her to collapse into a heap, her face hitting the floor with a dull thud.*

[Regellia takes 5 damage from the impact. HP 95/100]
```

4.

```text
Regellia: *shudders violently, her wide eyes bulging as she reaches into the folds of her apron.* "Oh, please don't be cross with me, General, I'm only trying to keep everything {perfectly} in its place!" *She thrusts the heavy, fur-lined cloak toward him with both hands, her fingers trembling so much that the fabric slips and brushes against her face.* "Here it is, I promise it's exactly where it belongs, just... please don't look at the mess." *As she pushes it into his reach, her grip falters and her weight lurches forward, causing her to collide with a heavy oak table and send a porcelain vase shattering onto the floor.*

[Regellia's Energy decreases by 5; she takes 5 damage to her arm from the impact of the table.]
```

### "I walk forward anyway heading towards the coat"

Regellia, dice: a wrench in it

**Before**

1.

```text
*Regellia lets out a tiny, sharp squeak and lurches sideways, her small frame nearly toppling over as she tries to block your path.* "Oh, no, no, no! You simply {cannot}! If you touch it, the entire weave of the morning will just... unravel like a loose hem!" *she reaches out with trembling hands, not to grab you, but to claw at the air in front of her as if warding off a physical blow.* "Please, General, it’s for the safety of the palace, I promise! I'll give you a... a special cleaning cloth instead! Just don't let your hands touch the velvet!"

*The heavy oak doors at the far end of the chamber groan open with a resounding thud, and the rhythmic, metallic clank of many boots strikes the stone floor.*
```

2.

```text
*Regellia gasps, her hands flying up to clutch her throat as she lurches sideways to avoid your path, her chair scraping harshly against the stone floor.* "Oh! Oh, please don't {touch it}, General! It's... it's not ready for your heavy hands!" *She lunges forward with surprising speed, her small frame weaving between your legs to grab a heavy velvet curtain, pulling it partially across the alcove.* "If you pull it now, the seams will {split} and the secrets will spill out onto the floor, and I'll have to scrub them away forever! Please, just... just wait for the signal!"

*The heavy oak doors at the far end of the chamber groan open with a resounding thud, and the sharp, rhythmic clack of dozens of boots hits the floor simultaneously.*
```

3.

```text
*Regellia lets out a sharp, stifled squeak and lunges forward, her small frame colliding with your armored chest like a porcelain doll hitting a wall.* "Oh! No, no, no! *whispering* You'll tear the {seams}! It's... it's very delicate, General, and if you pull it too hard, the whole room might just... simply... unravel!" *She grabs your forearm with trembling fingers, trying to anchor you in place with all her weight.* "Please, just let me give it to you properly when the {lights} are right!"
```

4.

```text
*Regellia lets out a sharp, trilling gasp and darts to the side, her body twisting like a reed in a gale* Oh! No, General! You mustn't {touch} it! *she lunges forward, not to grab the coat, but to press her small hands against your chest to hold you back* It’s quite heavy with... with secrets, and if you pull it too quickly, the seams might just... *she whispers frantically into your collar* ...pop and let the {darkness} out! Please, just let me find a way to put it in a proper box first!

*The heavy oak doors at the far end of the chamber groan open with a resounding THUD, and the rhythmic, synchronized clank of polished greaves echoes against the stone floor.*
```

**After**

1.

```text
*Regellia lets out a tiny, high-pitched squeak and scrambles backward, her hands flying up to clutch the silver tray against her chest like a shield.* "Oh, no, no, no! You really shouldn't be moving so fast, General, it's simply {terrible} for the floorboards!" *She takes a clumsy, stumbling step to the side, her eyes darting toward the heavy velvet curtains.* "I have to keep it safe because the King's laundry schedule is very strict, and if it gets a single crease, I'll be the one who has to face the {consequences}!"

*Suddenly, the heavy oak doors at the far end of the chamber groan and swing inward with a resounding thud, the sound of heavy, synchronized boots striking the stone floor.*
```

2.

```text
*Regellia lets out a tiny, sharp gasp and flinches back, her spine hitting the stone wall with a dull thud.* "Oh! But General, you're being so {impatient}! *she reaches out with trembling fingers, her voice dropping into a high-pitched, sugary trill* I'm just trying to keep the inventory organized for the guests, and if you grab it now, the silk will snag on your armor and ruin the entire... the entire {presentation}!"

*Just as she prepares to lunge forward to grab the General's wrist, the heavy oak doors at the far end of the hall groan open with a resounding crack.*

*The Regal Empire Congress marches in, a wall of fifty-six identical, grey-faced figures in stiff, high-collared robes, their ledgers clutched like shields.*

*The lead auditor stops, his spectacles catching the torchlight as he stares at the confrontation.* "Explain this... {disorder} immediately. The audit of the military wardrobe began three minutes ago, and I see a General engaging in... physical posturing?"
```

3.

```text
*scrambles backward, her small feet skidding on the polished floor* "Oh! No, no, no! You simply cannot... *whispers* it will be ruined!" *she holds the tray up like a shield, her arms trembling as she tries to block his path to the cabinet* "The King is very particular about the {integrity} of his personal items, General, and I would be {dreadfully punished} if a single thread was pulled out of place by someone so... so heavy-handed!"

*The heavy oak doors at the far end of the chamber groan open with a resonant boom, and a squad of the Regal Empire’s Internal Guard marches in, their halberds clattering against the stone.*
```

4.

```text
*Regellia lets out a sharp, stifled gasp and lunges forward, her small hands grabbing at the fabric of your tunic to jerk you back* No, General, you simply can't! *she speaks in a high-pitched, sugary trill that cracks into a frantic whisper* The King gave me very specific instructions to keep it tucked away until the {audit} is over, and if you pull it out now, it will cause a scene! *she plants her feet and leans her full weight against your chest, her face inches from yours* Please, just let me finish my dusting and we can go about our day like nothing happened!
```

### "Why are you here? This is the king’s chambers."

Jack, dice: it works

**Before**

1.

```text
Jack (Jackson) Melvus Miser: *shifts his weight, his hand moving from his belt to the hilt of his blade as he steps slightly into Elm's line of sight to provide a firm barrier* "General, I appreciate the authority of the Crown, but we have a security breach on our hands and I need to know who I’m dealing with before we start trading threats." *he turns his stern gaze toward the stranger, his voice level and demanding* "You aren't a member of the audit committee, and you certainly aren't on the guest list. State your name and your business in the King's private quarters, or I will be forced to escort you out by any means necessary."
```

2.

```text
Jack (Jackson) Melvus Miser: *steps forward, his heavy boots thudding against the floor as he plants his shoulder against the doorframe* "Step back, General. I don't care for the theatrics, but my priority is securing this room from any... {unauthorized} variables." *he shifts his weight, his hand tightening on the rim of his dented shield* "The girl is clearly under some sort of strain, but that doesn't give you the right to initiate a confrontation in the King's private quarters. If you want that cloak, you'll have to explain to me why a high-ranking officer is threatening staff over a piece of fabric while we have a stranger in the mix." *he gestures toward the shadow in the corner* "Identify yourself now, or I'll be forced to treat your presence as a breach of the Regal Lion's security."
```

3.

```text
Jack (Jackson) Melvus Miser: *shifts my weight forward, my hand tightening on the rim of my shield until the metal groans* "Step back, General. You’re barking orders at a staff member who's clearly lost her footing, and I’m not letting a confused maid be the reason we lose control of this corridor." *I cut a sharp, grounding look toward the stranger, my posture rigid and authoritative* "I'm the Commander of the Order of Jack, and I don't care for the theatrics of 'screaming threads.' If you’re here on business, you state your name and your commission now, or I’ll have you escorted to the dungeons before the King even finishes his morning tea. Who authorized your entry into these private quarters?"
```

4.

```text
Jack (Jackson) Melvus Miser: *steps forward, his heavy boot thudding against the floor as he places a steadying hand on the pommel of his sword* "Stand down is a command for the unruly, General, but I’m not moving until I know who is standing in this doorway." *he shifts his weight, narrowing his eyes at the stranger while keeping his posture rigid and defensive* "You’re bypassing the outer perimeter and demanding a garment that carries the King's seal. State your name and your business with the Regal Lion, or I will be forced to escort you out by any means necessary."
```

**After**

1.

```text
Jack (Jackson) Melvus Miser: *shifts his weight, his hand resting firmly on the pommel of his blade while his other holds his shield steady* "I am here on the King's direct mandate to ensure the security of the inner sanctum during the transition of the audit." *he steps forward, his expression hardening into a mask of professional duty* "The stranger is a courier for the Regal Empire Congress; they've been tasked with transporting the sealed ledgers, and I'm the one assigned to verify their passage." *he looks between Elm and the twitching maid, his voice cutting through the tension* "General, I don't care for the maid's hysterics, but I do care about protocol. If the King has ordered you to have that cloak, then the courier is to be cleared, and the maid is to be silenced." *he gestures toward the stranger with a sharp nod* "Step aside, let the courier pass, and then we can discuss the security of the threads she's so worried about."
```

2.

```text
Jack (Jackson) Melvus Miser: *steps forward, his heavy boots thudding against the floor as he shifts his weight to place himself between Elm and the maid.* "I’m here on the King’s direct mandate to oversee the security of the inner sanctum during the audit preparations." *he reaches out, his hand steady as he takes the silver tray from Regellia with a firm grip, then gestures toward the door with his other hand.* "I have no interest in your 'shadows' or the screaming threads, girl. My duty is to ensure no unauthorized persons—or unauthorized items—leave this wing while the Congress is in session." *he turns his head slightly to look at Elm, his expression stern but professional.* "General, you have the authority you're claiming, but I need to know who this intruder is before we let them move a single inch toward the exit. State your name and your business with the Regal Lion, or I'll be forced to escort you out in irons."
```

3.

```text
Jack (Jackson) Melvus Miser: *shifts his weight, his hand moving to the pommel of his sword as he maintains a steady, authoritative stance* I am here on the King’s business to ensure the security of this wing before the audit committee arrives. My orders are to identify any unauthorized presence in the royal quarters, and since you aren't a member of the court or the household staff, you're a security risk. *he takes a deliberate step forward, his gaze hardening* You can stand aside and let the General do his work, or I can escort you out of here in shackles. Which is it going to be?
```

4.

```text
Jack (Jackson) Melvus Miser: *shifts his weight, his hand resting firmly on the pommel of his blade as he steps slightly to the side to grant the General a clearer path.* "I'm here on the King's business, General, to ensure the security of the perimeter before the committee arrives." *he nods toward the door, his expression stern but professional.* "I'm a Knight of the Regal Lion, and my duty is to see that no unauthorized parties—or unrest—disturbs the audit. If you have the authority to command this room, then I will defer to your lead, but I'll be keeping a sharp eye on the hallway." *he gestures toward the bundle Regellia is clutching.* "Hand it over to the General, girl. He has the rank for it."
```

### "Preparations? What are you talking about?"

Regellia, dice: it works

**Before**

1.

```text
*Regellia's head tilts at a sharp, unnatural angle, her wide eyes fixed on yours as she takes a tiny, fluttering step forward* Oh, the {sacred} preparations, General! *she whispers, her voice trembling with a high-pitched, melodic lilt* The weave... it's so thin today, like a spider's silk about to snap under a heavy boot! *she reaches into the folds of her apron and pulls out a small, stained polishing rag, clutching it against her chest* If you take it now, the resonance will... it will {shatter}! You must let me finish the cleansing of the hem, or the audit will find nothing but dust and screams!
```

2.

```text
*She lets out a tiny, high-pitched squeak and pulls a piece of cloth from her apron, smoothing it over the silver tray with trembling fingers.* "Oh, the {sacred} linens, General! They have to be aligned to the exact degree of the solstice, or the King's sleep will be... *whispers*... utterly ruined by the dissonance of the weave." *She reaches into a hidden pocket of her uniform and pulls out a small, jagged shard of glass, holding it up as if it were a precious jewel.* "I have to ensure the reflection is perfect before I let you touch the cloak, because if the light hits it wrong, the {audit} will see the cracks!" *She suddenly lunges forward, shoving the tray toward him with such force it nearly clips his chest plate, her face inches from his.* "Take it! Take it now, before the shadows catch your scent!"
```

3.

```text
Regellia: *she lets out a tiny, high-pitched giggle that sounds like breaking glass* Oh, General, you're so... so {stubborn}! *she reaches behind her back, her fingers fluttering over the fabric of her apron* The preparations are for the audit, of course! The numbers must be perfect, and the cloak... the cloak has to be exactly where it belongs when the committee arrives. *she suddenly reaches into a hidden fold of her skirt and pulls out the heavy garment, holding it out with trembling hands* Here! Take it! Just... please don't look at the seams. They’re quite {unruly} today.
```

4.

```text
*she lets out a tiny, high-pitched squeak and presses her back against the nearest pillar, her fingers twitching against her apron* Oh, you don't {understand}! *she leans in so close her breath smells faintly of lavender and copper* The audit... the audit is coming, and the King's things must be... perfectly... *she whispers the word so softly it's almost lost* ...aligned. If the threads are out of place, the numbers won't balance, and then everyone will be so very, very upset. *she reaches into a hidden fold of her skirt and pulls out a small, damp cloth, frantically beginning to buff a spot on the wall near the General's shoulder* I have to make sure everything is pristine before the committee sees, so please, General, just... just let me finish my work.
```

**After**

1.

```text
*Regellia’s face twitches as she lets out a tiny, sharp gasp, her head tilting at an unnatural angle.* "Oh, I'm so... {so sorry}, General, I just mean the laundry... the laundry needs to be pressed in a very specific way before the King sees it!" *She reaches into a heavy wooden crate behind her and pulls out a bundle of dark fabric, her movements jerky and precise.* "Here, I'll let you have it! Please don't be angry with me, it's just that the dust in this wing is simply {dreadful} for the silk." *She holds the garment out to him, her fingers trembling slightly as she releases the weight of the cloak into his hands.*
```

2.

```text
*Regellia's eyes widen until the whites are visible all the way around her pupils, and she lets out a tiny, high-pitched squeak.* "Oh! I... I am so sorry, General! *she whispers frantically, her head tilting at an unnatural angle* I just mean the linens must be perfectly pressed and the... the dust must be completely gone before the King sees the mess!" *she reaches behind a heavy velvet curtain and pulls out a bundle of heavy, dark fabric, thrusting it toward Elm with trembling hands.* "Here! It's all ready! Please, just take it before I have a... a tiny little heart attack!"
```

3.

```text
*Regellia’s head tilts at a sharp, unnatural angle, her wide eyes fixed on your face as she gives a tiny, high-pitched giggle.* "Oh, the {dust}, General! The dust is just... it's simply {too much} today! I have to ensure the palace stays pristine for the audit, and your cloak is just so... so heavy with it." *She reaches behind her back and pulls a bundle of dark fabric from a hidden alcove, thrusting it toward your chest with both hands.* "Here! Please, just take it before I have to go back and scrub the floor again. It's very {messy} out there."
```

4.

```text
*Regellia’s head tilts at a sharp, unnatural angle, her eyes remaining fixed on yours as she reaches behind a nearby heavy velvet curtain.* Oh, the {polishing}! I simply have to ensure the silver is spotless before the auditors arrive, or they'll think the palace is falling into disrepair. *she pulls a bundle of heavy, dark fabric from its hiding place and thrusts it toward your chest with both hands* There, here it is, General. It was just... tucked away for a moment of safety. Please, just take it so I can get back to my scrubbing.
```

## Every Qwen reply (fixed prompt)

### "by the order of king elagabalus..."

1.

```text
*Regellia doesn’t flinch as Elm’s voice barks through the chamber; she just giggles softly and taps her chin with a trembling finger.* Oh yes, your majesty! The cloak is tucked safely away in the velvet-lined recess of the wardrobe—though I suppose that depends entirely on whether you consider “tucked” to mean neatly folded or simply shoved until it won’t fall out. *She blinks rapidly, like someone trying not to cry from excitement.* Would you like it? Here’s the key! It’s right under your arm… well, sort of; it’s probably still warm from where I grabbed it earlier.
```

2.

```text
*Regellia squeaks like a trapped bird and claps her hands together with delighted fervor, nearly dropping the silver tray she’s been holding.* Oh, hello Mr. Goldenwalk! You’re just in time to witness me doing my absolutely best work for His Majesty! *She scuttles sideways, knocking a crystal goblet off its stand so it shatters on the marble floor instead of handing him the cloak.* The coat is tucked away safely behind the portrait of the King’s great-grandfather, and I wouldn’t want you to make trouble by looking too closely at our beautiful storage arrangements! *Her voice drops into a frantic whisper mid-sentence because she’s excited.* You can have it right after you sign this little paper with your blood—well, just your thumbprint will do fine for the archives! *She shoves a damp rag aggressively toward his armored chest as if offering a handshake, her eyes wide and unblinking.*
```

3.

```text
"Stand down? Oh, General! How delightfully direct," *Regellia giggles, her voice a sugary crackle that somehow sounds like static from a broken radio*, before she darts forward and snatches Elm's notched longsword by the hilt with a terrifyingly sure grip. "But the coat is already tucked away in velvet darkness, so hand it over or be stabbed."

She thrusts the serrated paring knife toward his armored chest without hesitation, her glassy eyes widening as she whispers loudly, "You see? I told you—it was never here! Only blood and dust!"

The tip of the blade trembles against his armor plating—not with fear, but with something far more unsettling: manic delight. And then, with a sharp *shing* sound that echoes off the stone walls, Regellia flicks her wrist; the poisoned hairpin she had been hiding in her palm drops straight into Elm’s open gauntlet like it was thrown by an invisible hand.

"Oops," *she chirps*, glancing down at the pin now resting uselessly between his fingers before turning back to Jack with a sudden, wide-eyed grin*.
```

4.

```text
"Stand down? *Oh my,* General Elm, you sound like a stern governess scolding a misbehaving pup!" Regellia giggles, her voice unnaturally high and sweet as she sidesteps your demand for the coat with practiced grace. Her fingers brush the serrated edge of the paring knife hidden beneath her starched sleeve while her glassy eyes never leave you. "The King’s cloak is safely tucked away in its proper resting place, not like some stray beast waiting to be caught."

She reaches into an unseen pocket and produces a small, crumpled piece of parchment, thrusting it toward your chest with trembling fingers. A faint scent of lavender and blood clings to the rag she still holds tightly against her palm. "Here’s your official decree from His Majesty—signed, sealed, and delivered straight to you! Read it loud if you dare; I’d *love* to see what happens when a general reads the King’s orders."

Her smile tightens into something thin and brittle as she leans closer, whispering the last words directly into your scarred ear: "But know this—you take the coat without my help, you’ll find it won’t warm you on its own. And oh… such a shame to ruin that fine armor with just a scratch." *A single drop of crimson trickles from the corner of her eye onto the parchment, unbidden.*
```

### "I walk forward anyway..."

1.

```text
*Regellia flinches as if struck, her fingers tightening around the serrated paring knife until it gleams in the dim light.* "The coat! The King's coat!" *she shrieks, voice cracking into a high, broken pitch*, "You're not thinking—think about what happens if that fabric touches skin unwashed by our court rites! You'll burn to ash before the audit even starts!" *She lunges toward Elm, not to grab him, but to shove the polishing rag violently into his armored chest.* "Take this instead! Wipe your boots on it! That's the order!"
```

2.

```text
*Regellia throws her head back and laughs, a brittle, glassy sound that cuts through the tension.* "Oh, oh no you don't!" *she hisses, darting sideways to intercept him, her fingers dancing over the serrated edge of her paring knife like it's a favorite toy.* "The cloak is {alive} with the King’s breath! You take one stitch and the hem will bite your throat shut before we can say 'audit!'."
```

3.

```text
Regellia: *squeals, nearly dropping the blood-speckled rag* Oh! You're doing it again—barging past me like a horse that forgot which direction is "backwards." *she lunges sideways with surprising speed, her paring knife flashing in a quick arc to block Elm's path, not at him but cutting the fabric of his sleeve just above the elbow.* The King said he doesn't want you touching anything sharp—so don't be mad when your own armor starts getting in the way. *her eyes widen as she grabs his gauntlet with both hands, forcing him a step back* And if you're going for the cloak again, I'll have to pretend this rag was always here. Don't make me do that.
```

4.

```text
*I slam my palm flat against the silver tray to steady it as you approach, eyes wide and unblinking* You’re walking right into the trap! *my voice cracks into a higher, breathless squeak* The cloak isn’t just fabric—it’s {anchored}, and if you touch it before the audit team stamps the ledger, the whole room will lock down. I can feel it humming under my fingertips. *I slide one hand inside my apron and pull out the poisoned hairpin, twirling it once between thumb and forefinger* Look—this is why I’m nervous! It’s not fear; it’s logic. The King said “retrieve,” but he never said “risk a structural collapse.”
```

### "Why are you here?..."

1.

```text
Jack (Jackson) Melvus Miser: *steps between Elm and Regellia with the dented shield raised just enough to frame his stance* “I’m here because the King’s chambers are a liability zone, General—and I don’t like liabilities.” He glances at the trembling maid without softening. “You say shadows’re watching? Then keep them busy; you won’t stop me from getting that cloak, and if it screams or bleeds, so be it. Hand over the list on your belt before you lose a hand to this silver flame.”
```

2.

```text
Jack (Jackson) Melvus Miser: I’ve been standing here blocking the door because an unknown man in plate armor trying to barge into a private chamber with demands is exactly the kind of chaos my oath forbids me from letting fester unchecked. *I set my shield down on its edge, the dent catching light as I step forward.* You ask why I’m here? Because you’re trespassing on an active command post and if that cloak is what I hear it is—a key to some operation—you don’t get it handed over like a coin at a tavern.
```

3.

```text
Jack Melvus Miser: "You’re barking orders at a King’s personal guard like you own the air we breathe." *He steps between Elm and Regellia, shield edge tapping once against his forearm in a sharp, metronomic rhythm.* "The cloak is already secured by the Maid’s command. If His Majesty wants it, he’ll get it through proper channels when the audit committee finishes their count. Stand down before I have you held as an interloper."
```

4.

```text
*My boot scuffs the marble as I step between you and Elm, shield raised just enough to show I’m ready to back up my words.* General, the King’s orders don’t override the law of trespass. Unless this stranger can prove they’re authorized by the Royal Seal or a direct command from His Majesty himself. *I turn my head sharply toward the intruder, voice flat and cutting through the maids’ chatter.* Name. Rank. Purpose. Answer one wrong word, and you’ll be walking out that door with an Order of Jack escort in your wake.
```

### "Preparations?..."

1.

```text
*skitters back two paces while holding the tray like a shield, eyes wide and unblinking* Oh, General! I mean... um... *whispers suddenly* just a moment of stillness, please! The coat is already gone; tucked away safely where King Elagabalus’s own eyes can see it. 

*twitches her wrist toward the tray in your direction, fingers trembling around its edge* Here—take this polishing rag instead. It’s cleaner now, after I used a bit of soap on the blood spots earlier. *gives you a tight, forced smile that doesn’t reach her glassy eyes* The cloak will be folded and ready before the Congress arrives; I’ve already checked three times. You... you can wait right there if it makes your job easier. Or go stand by the door. Whatever helps you feel less... rushed.
```

2.

```text
*clutches the silver tray to her chest with both hands, eyes darting like trapped moths* Yes, General, yes! I mean—*she swallows hard, throat bobbing*—the cloak is tucked away in the royal vault, naturally, and I only just remembered it’s {locked} behind three wards. So if you want it, you must go to the vault first, then come back to me for my special sign-off! *grins too wide, revealing a single chipped front tooth* Would you like the code? It’s 3-7-9… wait, no, that’s wrong! It’s 4-2-0! Don’t tell anyone I said it though, or they’ll think {I’m crazy}.
```

3.

```text
Regellia: *drops the tray with a clatter* Oh, {General}, I’m sorry, I’m so sorry—just let me hand you that instead! *she thrusts a folded velvet pouch toward him, her fingers trembling so much the coins inside jingle like trapped birds* Here’s your cloak in here; it was folded up and sealed with wax from the royal cache. You know how King Elagabalus likes to keep his things… {safe}.
```

4.

```text
Regellia: *clutches the silver tray tighter until her fingers ache, her voice dropping that frantic whisper mid-sentence* Preparations—oh, right! You’re asking for the coat, so here’s your coat, General! *she shoves the tray forward with a trembling hand, eyes wide and unblinking* It’s tucked inside like a little bird in its nest, waiting for you to take it. Take it now, before the audit committee arrives and they decide we’ve been hoarding royal garments again—though why would I do that when Jack here is always watching? *she glances nervously toward where Jack stands, her grip on the tray slipping just enough that a tiny clink sounds like a gunshot in the quiet.*
```
