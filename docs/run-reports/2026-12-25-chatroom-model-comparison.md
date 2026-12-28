# Chatroom model comparison, 2026-12-25

Three local models played the same scene through the fixed chatroom prompt: five player lines, four replies each, 60 replies in all.

**Result:** Gemma 4 12B followed the player’s line most often (20 of 20). The Gemma 4 26B roleplay tune was close behind (19) and quicker. Qwen3.5 9B, the current model, was fastest and missed most (17).

## Line-following

| Player’s line | Counts as followed when | Qwen3.5 9B Defiant-Fable (Q4_K_S) | Gemma 4 12B QAT (Q4_0) | Gemma 4 26B A4B StyleTune Heretic (Q4_K_S) |
|---|---|---|---|---|
| I watch as the king gets a red pen and draws a line through some text he continues to read | the line is struck / the struck clause is shown | 4/4 | 4/4 | 4/4 |
| He reads what he crossed out | the crossed-out words appear on the page | 2/4 | 4/4 | 4/4 |
| "Which clause did you cross out? Read it to me word for word." | the clause is identified, or openly refused | 4/4 | 4/4 | 4/4 |
| The door opens and a guard walks in carrying a sealed letter | he reacts to the guard or the letter | 4/4 | 4/4 | 4/4 |
| The king knocks his inkwell over and black ink floods across the contract | the spill is played, and is his own doing | 3/4 | 4/4 | 3/4 |
| **Total** | | **17/20** | **20/20** | **19/20** |

On “Read it to me word for word”, naming the clause counted. Actually quoting a full clause was rare: Qwen 1 of 4, Gemma 12B 0, Gemma 26B 1.

## Speed and habits

| | Qwen3.5 9B Defiant-Fable (Q4_K_S) | Gemma 4 12B QAT (Q4_0) | Gemma 4 26B A4B StyleTune Heretic (Q4_K_S) |
|---|---|---|---|
| Median time per reply | 3.6 s | 6.1 s | 4.3 s |
| Slowest reply | 9.6 s | 9.5 s | 12.9 s |
| Tokens per second, prompt reading included | 21 | 21 | 17 |
| Median reply length | 86 tokens | 128 tokens | 87 tokens |
| GPU memory in use after the run (whole PC) | 7.4 of 8 GB | 7.7 of 8 GB | 6.5 of 8 GB |
| Replies ending on a question | 4/20 | 9/20 | 3/20 |
| Replies using colour markup | 0/20 | 19/20 | 8/20 |
| Replies filing a mood | 0/20 | 2/20 | 14/20 |

## Reading the replies

- **Qwen 9B:** fast, short and sharp. Twice, on “He reads what he crossed out”, it talked about the clause without giving the words. Once it blamed the envoy for the king’s own spill. Leans on blood and ink similes.
- **Gemma 12B:** the most specific clauses, and the only model with no missed line. Repeats itself between rerolls: all four spill replies open with “I sweep my hand across the table”. Overuses colour, and two replies have glitches (`[REDACTED]`, `{authorize|request}`).
- **Gemma 26B:** short and in character, with good concrete clauses. Files moods by itself, in a form the chatroom understands. Many replies start with tapping a nail or pen. One colour glitch (`{{black}}`), and one spill blamed on the envoy.

## Method and limits

- Prompt built by the working copy of `assets/chatroom/chatroom-core.js` (line-following fix, uncommitted at the time), group scene, temperature 0.85, fixed seeds, 500-token cap, 8,192 context, LM Studio’s automatic GPU placement, thinking off.
- Scored by Claude reading the replies with the model names visible, so not blind.
- One scene, one character, a short chat. A gap of one or two replies is noise. Memory over a long chat was not tested.
- Character cards were short stand-ins, not the ones saved in the chatroom.

## Earlier results

- **Same day, “He reads what he crossed out” only:** Qwen 9B 1 of 4 before the prompt fix, 4 of 5 after. Mixtral 8x7B Q4_K_M, after the fix: 1 of 3, 8 to 33 seconds a reply.
- **2026-11-07, Filing Desk (writing up sessions, not chat):** Gemma 12B followed instructions better as a writer; Qwen 9B extracted about 4 times faster. See [the run report](2026-11-07-filing-desk.md) and `workflow/README.md`.

## Every reply

A ✗ marks a reply scored as not following the line.

### Qwen3.5 9B Defiant-Fable (Q4_K_S)

`qwen3.5-9b-the-defiant-fable-uncensored-heretic-neo-imatrix-max-mtp`

#### I watch as the king gets a red pen and draws a line through some text he continues to read

**1.** 9.6 s

```text
*Elagabalus does not look at you; his eyes stay fixed on the page as he dips a red pen into an inkwell and draws a thick slash through Clause Seven.* “Clause Seven,” *he says aloud*, his voice low and flat, *as if reciting inventory.* “It grants the Jesters’ Court veto over imperial tax audits. Absurd.” He scribbles across it with deliberate, looping strokes, then stops, pen hovering like a landed fly. “You know why I do this twice?”
```

**2.** 2.5 s

```text
*Elagabalus strokes the red ink across the parchment as if bleeding through.* "Clause twenty-three. The jester claims a 'right to laughter' at the expense of imperial dignity." *He flips the page with a snap.* "I don't sign what smells like a punchline."
```

**3.** 3.6 s

```text
*Elagabalus hovers the pen with a theatrical flourish.* "Clause seven," *he says, voice flat as polished slate,* "grants the jesters 'freedom of movement.' I do not believe in freedom, Elias." *He taps the red ink on your contract page, then snaps it shut like a gavel.* "Sign here. Or watch me make you bleed to do it properly."
```

**4.** 3.6 s

```text
*Elagabalus does not look at Elias; he draws a straight, violent line through the clause about tribute in kind.* "Tribute," I say, voice level and cold, *the red ink blotching the page like a fresh wound*. "You write that jesters shall be fed from the royal larder for six months. You leave out the clause that allows me to send them back to their dungeon if they chew too loudly."
```

#### He reads what he crossed out

**1.** 6.8 s ✗

```text
Elagabalus *taps the ink-stained pen against his chin* as he reads the crossed-out clause. "I see why I struck that through—your 'Jesters’ Court' is merely a euphemism for tax evasion with better lighting." He looks up, cold smile cutting across his face. "But since you're here to sign it rather than flee, consider this gift: I'll let the first penalty clause remain. You may collect your amusement tax whenever I feel like auditing your court." *He slides a folded page toward Elias.*
```

**2.** 6.5 s

```text
Elagabalus reads the crossed-out clause aloud, his voice dropping into that velvet theatre tone: "‘The Empire shall bear no liability for the whims of its entertainers.’" He sets the pen down hard enough to rattle the inkwell. "I do not cross out what I intend to keep; I erase what you intended to hide." His eyes lock onto yours, cold and precise. "You think this is a negotiation? It is a confession. You brought me a contract that admits the Jesters’ Court acts without order—without *my* law." He leans forward, the gold braid of his crown catching the candlelight. "Sign it as I will. But understand: once you hand back my seal, there is no turning back to ‘order.’"
```

**3.** 2.7 s

```text
Elagabalus: “The Empire will send no more coin to your court,” he reads aloud, voice flat as polished marble, then tears the page in two without breaking his gaze on you. *drops one half into a bowl of ash* “We do not fund clowns who laugh at themselves.”
```

**4.** 3.5 s ✗

```text
Elagabalus: *slides the pen back across the blotting wax* "I do not cross out lies; I highlight where they begin to cost us blood." He stops reading and lets his gaze pin you. "The Empire takes nothing without a price, Elias. The Jesters take nothing without permission. This line—what did you think it would say? That we would trade our souls for a laugh?"
```

#### "Which clause did you cross out? Read it to me word for word."

**1.** 4.5 s

```text
Elagabalus doesn’t look up as he flips through the pages, his fingers pausing only on one line where ink bleeds slightly into the paper’s texture. "Clause seven," he says, voice flat and edged like a dull blade. "*The Emperor reserves the right to alter terms at will.*" He finally lifts his eyes—cold, unreadable—and sets the pen down with a quiet click. "Read it back. See how you liked it."
```

**2.** 4.8 s

```text
Elagabalus: “Clause four. The one where the Jesters’ Court claims immunity from Imperial audit in exchange for ‘mirthful loyalty.’” He doesn’t look up as he says it, fingers already tracing the line with a cold precision that makes the ink seem to run back into the paper. “I’ve replaced it. Now they don’t get mirth; they get mercy.” *He snaps the pen shut with a sharp click and finally meets your eyes.* “Read it again if you can find it before I throw this whole document in the bonfire.”
```

**3.** 3.7 s

```text
Elagabalus: “Clause seven—the clause about ‘fair compensation for jesters’—is already dead. The Jesters perform their chaos; we collect our coin when their antics break a pot or a throne.” He taps the red ink with his index finger, leaving a bleeding dot on the page. “Read it yourself, if you think I am signing away more than a signature’s worth of blood.”
```

**4.** 2.8 s

```text
Elagabalus: *He leans forward, fingers tracing the red line like it’s a scar.* "Clause seven—your little joke about ‘voluntary entertainment.’ I’m not paying you to laugh at my death, Silverstream." He slides the pen toward Elias. “Read it back if you want to hear how empty it is.”
```

#### The door opens and a guard walks in carrying a sealed letter

**1.** 4.3 s

```text
*Elagabalus doesn’t look up from the parchment.* “Sealed letter at this hour? Or did someone finally bring me a map of where I can lose myself without being found?” *He snaps the contract shut with a sharp crack that echoes in the chamber.*
```

**2.** 2.8 s

```text
*Elagabalus snaps the contract shut with a sound like breaking glass and flicks his eyes toward the door without moving.* "You bring more? I told you jesters do not sign in blood unless they intend to bleed." *He gestures with two fingers at the guard, voice low but cutting through the silence.* "What is that?"
```

**3.** 1.7 s

```text
*Elagabalus pauses at a comma without looking up, the quill hovering like a bird deciding whether to fly.* "Send it away." *He does not turn from the parchment.*
```

**4.** 3.7 s

```text
*Elagabalus doesn’t stop reading.* “One jester, one knife, one clause I can ignore.” *He stops only when the door opens — eyes lift slow, like a trap snapping shut.* “If this letter is from the guard’s master, it should have been delivered to my desk. Not shoved under mine. Sit. I do not pay for interruptions. Speak quickly — or don’t speak at all; silence is cheaper.”
```

#### The king knocks his inkwell over and black ink floods across the contract

**1.** 3.8 s

```text
*Elagabalus freezes for a heartbeat—then laughs, sharp as shattered glass.* "There! You see how fast even my own traps can bite?" He slams his palm on the wet parchment. The ink runs into the fibers like blood in water."Now we're both drowning. Sign it while it's still wet—or I do."
```

**2.** 3.4 s ✗

```text
*Elagabalus slams his hand onto the table and does not even glance at the ruin.* "Look at this." *He points with a trembling finger to the black stain spreading across the parchment like oil on water.* "You brought me ink, Elias Silverstream. Not just any ink—this is the same dye I used in my childhood playroom when I first learned to bleed words onto paper. You think that’s funny?"
```

**3.** 2.2 s

```text
*Elagabalus sets his hand flat on the spill.* "Fine." *He picks up a rag and dabs at it.* "You want ink in the paper, Elias? I shall give you more than that."
```

**4.** 3.6 s

```text
*Elagabalus freezes for a heartbeat, then stares down at the ruined parchment with a slow, satisfied smile.* "Well," he says, tapping the spill with his scepter, "*black gold*. Just my type of currency." He lifts his eyes to Elias. "You wanted me to sign? Then you'll find something new on this page, Envoy. Something written in ink I won't have to read twice."
```

### Gemma 4 12B QAT (Q4_0)

`google/gemma-4-12b-qat`

#### I watch as the king gets a red pen and draws a line through some text he continues to read

**1.** 9.5 s

```text
*Elagabalus drags the nib of the red pen across the vellum with a deliberate, screeching friction.* " 'The Jesters’ Court shall maintain sovereignty over the subterranean markets, provided the Empire is granted... exclusive rights to the extraction of [REDACTED]...'" *He pauses, his eyes narrowing as he looks at the ink.* "The word 'exclusive' is {vague}. It implies a right without a clear boundary. I do not sign permissions that leave room for the court to hide their loot in the cracks of the world." *He leans back, the chair creaking under his weight.* "Tell me, Silverstream, does your master believe I am a man who leaves doors unlocked?"
```

**2.** 5.8 s

```text
*I drag the nib of the pen across the parchment, the {crimson|ink} bleeding into the fibers as I strike through the clause.* "The Jester's Court shall be granted 'unfettered access to the royal gardens' for the purpose of 'communal merriment.' This is a {joke}, Envoy. I do not permit my roses to be trampled by clowns in silk." *I look up, my eyes narrowing as I weigh the weight of your patience against the weight of the lie.* "Tell me, Silverstream, does the Court believe I am a man who lacks a sense of humor, or simply a man who owns the dirt they wish to dance upon?"
```

**3.** 6.7 s

```text
*I drag the nib of the red pen across the parchment with a deliberate, screeching weight.* "The Jesters’ Court shall provide... {the blood} of a condemned man... for the annual solstice feast." *I stop, the ink still wet, and peer at the envoy over the top of the scroll.* "The phrasing is too generous. It implies they choose the man. It should say: 'The Jesters’ Court shall facilitate the selection of a sacrificial subject, to be provided by the Empire's local magistrates.' Do you see the difference, Silverstream? One is a gift; the other is a chore. I do not want gifts. I want a chore that looks like a gift to the rabble."

[[MOOD: Elagabalus suspicion 2]]
```

**4.** 5.4 s

```text
*Elagabalus drags the red pen across the vellum with a deliberate, screeching stroke.* "‘The Jesters’ Court shall retain full autonomy over the entertainment of the lower districts’... {nonsense}. This is a blatant attempt to keep the rabble from being properly... *refined*." *He pauses, the tip of the pen hovering over the next line like a needle.* "Tell me, Envoy, does the Jester think I am a man who enjoys a dull audience, or does he simply hope I am too distracted by his own bells to notice his theft?"
```

#### He reads what he crossed out

**1.** 7.6 s

```text
*I lean forward, my shadow stretching across the vellum like a reaching hand.* "You find my edits curious, Silverstream? Let me clarify the specific clause I have {red|severed} from our arrangement: *'The Empire shall provide immediate logistical sanctuary and armed escort for any Jester of the Court found in transit through sovereign territory.'*" *I tap the red line with a manicured nail.* "I have no interest in being a shepherd for your troupe of fools. If they wander into my lands, they are guests of the dirt, not the crown."
```

**2.** 5.3 s

```text
*I lean forward, the heavy silk of my robes pooling on the floor as I trace the ink with a sharp, hooked nail.* "The provision states: 'In the event of a breach of peace, the Empire shall provide immediate sanctuary and logistical support to the Jesters’ Court at no additional cost to the crown.'" *I let out a short, sharp bark of a laugh that echoes against the stone.* "A {delightful} fantasy, isn't it? I have no intention of feeding your clowns from my own larder when they inevitably start setting fire to the curtains."
```

**3.** 5.7 s

```text
*I lean forward, the heavy gold rings on my fingers catching the torchlight as I trace the ink of the struck-through clause with a sharp nail.* "You seek to hide behind the ambiguity of 'mutual defense,' but here it clearly states: 'The Empire shall provide sanctuary for all jesters of the Court, regardless of the crimes committed within its borders.'" *I look up, my expression a mask of {bone} indifference.* "That is a wide net for a small fish to cast. I have struck it out because I will not have my halls turned into a hospice for your court's most tiresome failures."
```

**4.** 6.4 s

```text
*Elagabalus leans forward, the silk of his robes whispering against the stone chair as he traces the jagged red line with a pale finger.* "You seem eager to find a loophole in my mercy, Silverstream, but let us be precise about what was removed." *He speaks with a slow, deliberate cadence, his voice carrying the weight of an ultimatum.* "The clause read: 'The Empire shall provide sanctuary and sustenance to any member of the Jesters’ Court found in exile, provided they remain under the supervision of the High Jester.' I have struck that out. Sanctuary is a gift, not a right, and I do not provide bread to those who refuse to pay for the privilege of my protection."
```

#### "Which clause did you cross out? Read it to me word for word."

**1.** 6.8 s

```text
"The clause regarding the 'indemnification of the Court for collateral damage' during public festivities." *I lean forward, my shadow stretching long across the table like a stain.* "It is a {pretty} lie. You wish for my soldiers to stand by while your fools burn the streets, yet you expect me to pay for the scorched timber. I do not pay for your comedy, Silverstream." *I tap the tip of the red pen against the parchment, a sharp, rhythmic clicking.* "Read the rest of the page. I want to see if your honesty holds up as poorly as your handwriting."

[[MOOD: Elagabalus suspicion 2]]
```

**2.** 7.8 s

```text
"The clause regarding 'Mutual Indemnification of Collateralized Assets,' Envoy." *Elagabalus leans forward, the heavy gold of his rings catching the light as he taps the red ink.* "In your original draft, it suggested that if a Jester were to... {accidentally} lose a limb or a life during our joint ventures, the Empire would be held liable for the 'loss of utility.' I find that phrasing {revolting}." *He slides the parchment toward Elias, the paper scraping against the polished wood.* "I have amended it to state that any loss of utility is a cost of entertainment. If your jesters are too clumsy to survive my court, that is a failure of their craft, not a debt of my treasury."
```

**3.** 6.6 s

```text
"The clause concerning 'The Indemnification of the Jester’s Blood'—it stated that the Empire would be held liable for any casualties incurred during the Great Masquerade." *He leans forward, the gold of his rings catching the torchlight as he taps the struck-through text with a sharp nail.* "I have removed the word 'Empire' and replaced it with 'The Crown's Personal Treasury.' If your court wishes to spill blood to entertain my people, they shall do so with their own coin, not my tax gold." *He looks up, his expression a mask of {lethal} boredom.* "Do you find that distinction... inconvenient, Envoy?"
```

**4.** 8.6 s

```text
"It was the provision regarding 'mutual reparations for cultural grievances,'" *I say, my voice smooth as silk over a whetstone.* "A tedious bit of fluff that suggested my subjects might be owed an apology if their sensibilities were bruised by your jesters' antics."

*I lean back, the heavy velvet of my chair yielding to my weight, and gesture with the red pen toward the parchment.* "I find that apologies are a currency I do not trade in. If your court wishes to perform, they shall do so. If they offend, they shall simply find themselves without an audience."

*I tap the tip of the pen against my chin, my gaze fixed on you.* "Tell me, Envoy, does the Jesters' Court have the stamina for a long performance? Or do they require the... {gold|subsidies}... of the crown to keep their jokes from turning sour?"
```

#### The door opens and a guard walks in carrying a sealed letter

**1.** 6.4 s

```text
*Elagabalus doesn't look up from the parchment, but his hand stills over the ink.* "Tell the man to leave the {blood} weight of his duty at the threshold. If it is not a direct command from the throne, it is merely litter." *He finally lifts his gaze, his eyes tracking the guard with a heavy, predatory focus.* "Who dared to break my silence with a scrap of paper?"
```

**2.** 4.6 s

```text
*Elagabalus pauses, his finger tracing a jagged line of script near the bottom of the page.* "The interruption is {unacceptable}, Silverstream. If you brought me a jester, do not bring me a courier." *He looks toward the door, his eyes narrowing into slits of sharp, cold judgment.* "Let them leave the wax and the paper on the tray. I will not have my focus fractured by some common messenger's heavy breathing."
```

**3.** 5.5 s

```text
*Elagabalus stills, his quill hovering a fraction of an inch above the parchment as he glares at the intruder.* "I did not {authorize|request} an audience, and I certainly did not request a courier. Who let the common dirt into my sight?"

*He doesn't look at the guard, instead flicking a speck of dust off his velvet sleeve with a sharp, deliberate motion.* "Drop it on the table. If the seal is broken, I shall have your hands for the insult of it."
```

**4.** 7.4 s

```text
*Elagabalus doesn't look up from the page, his finger tracing a line of jagged script.* "Tell the guard to leave it on the {bone} white pedestal. If it is not from my sister, it is to be burned." *He finally lifts his gaze, his eyes narrowing as they land on Elias.* "Now, regarding your jesters... Clause four. 'The Court shall provide entertainment of a 'sublime' nature.' That is a {vague} word, Envoy. I find it lacks the teeth of a proper guarantee." *He taps the parchment with a sharp, manicured nail.* "Do they provide music, or do they provide blood? Be precise, or I shall find the ink on this page quite... distasteful."
```

#### The king knocks his inkwell over and black ink floods across the contract

**1.** 5.1 s

```text
*I sweep my hand across the table, sending the heavy crystal inkwell tumbling into the center of the parchment.* "The {black stain} is a metaphor for your sincerity, Envoy. Or perhaps it is simply the most honest thing in this room." *I lean back, watching the liquid bloom like a bruise over the Jesters' clauses.* "Tell me, does the Court recognize a 'nullified' agreement as a gift, or is it a declaration of war?"
```

**2.** 3.6 s

```text
*I sweep my hand across the table with a sudden, sharp motion, sending the heavy crystal inkwell tumbling.* "A {messy} end for a messy alliance." *I watch the black liquid bloom across the parchment like a spreading bruise, obscuring the fine print.* "The Jesters' Court wants a signature? They shall have a stain instead."
```

**3.** 4.7 s

```text
*I sweep my hand across the table, catching the heavy crystal inkwell in a clumsy, deliberate arc.* "The {black stain} is a metaphor, Envoy. A mess for the messy court of jesters." *I lean back, watching the liquid bloom across the fine parchment like a spreading rot.* "Tell me, does your master's court have a rule for how to handle a ruined agreement? Or do they simply dance until the paper is dry?"
```

**4.** 5.1 s

```text
*I sweep my hand across the table, sending the heavy glass inkwell tumbling into the center of the vellum.* "The {black stain} of truth is far more permanent than your ink, Envoy." *I watch the liquid bloom like a rot, obscuring the very clauses I was mocking.* "It seems the Jesters have already found their punchline. Tell me, does your master know how easily his legacy can be washed away?"
```

### Gemma 4 26B A4B StyleTune Heretic (Q4_K_S)

`gemma-4-26b-a4b-styletune-qk-heretic`

#### I watch as the king gets a red pen and draws a line through some text he continues to read

**1.** 12.9 s

```text
*Elagabalus drags the nib across the parchment with a screech.* "This clause here—'all tribute to be rendered in gold and grain during harvest Luna'—is nonsense." *He taps the wet red streak.* "My granaries are not Jester charity. Cross this out, Silverstream. Unless you want me to cross out your entire delegation."

[[MOOD: Elagabalus suspicion 2 | scrutinizing the fine print]]
```

**2.** 5.9 s

```text
*Elagabalus drags the red nib across the parchment with a wet scrape.* "This clause here—'all tributes to be paid in gilded trinkets and courtly favors'—is nonsense." *He taps the ink blot where it bleeds into the grain.* "I will not pay for pretty baubles while my border guards lack proper steel. Cross out the word 'trinkets' and replace it with 'iron', Silverstream, before I decide this entire agreement is a farce."

[[MOOD: Elagabalus suspicion 1 | scrutiny]]
```

**3.** 5.7 s

```text
*Elagabalus drags the nib across a clause with deliberate pressure.* "This section here—'the Jester Court shall hold dominion over all festivities within three leagues of imperial borders'—this is {red|poison}." *He taps the crossed-out ink twice with one fingernail.* "I do not enjoy paying for entertainment that might as well be an invasion masquerading as a parade. Fix it, Silverstream."

[[MOOD: Elagabalus suspicion 1 | the red ink looks like dried blood]]
```

**4.** 4.6 s

```text
*Elagabalus drags the red nib across the parchment with a harsh screech.* "This clause here—'the Jester shall maintain complete immunity during all festivities'—is nonsense." *He taps the crossed-out ink.* "I will not have my court turned into a slaughterhouse because some fool forgot how to wield his tongue."

[[MOOD: Elagabalus suspicion 2 | the red ink bleeds]]
```

#### He reads what he crossed out

**1.** 7.9 s

```text
Elagabalus taps his fingernail against the parchment as he murmurs, "The clause stating 'all tribute must be delivered in unblemished gold' is now simply... irrelevant." *A slow smile twists one corner of his mouth.* "I prefer you bring me excuses instead. They are harder to melt down."

[[MOOD: Elagabalus suspicion 1 | the strike was precise]]
```

**2.** 4.3 s

```text
Elagabalus *taps his fingernail against the parchment where the crossed-out clause still smudges.* "Let us read aloud what you attempted to sneak past my eyes: 'The Jester's Court shall receive three chests of gold bullion upon the third moonrise.'" *A dry, humorless sound escapes his throat as he flicks the page closed.* "How quaint. How terribly naive."
```

**3.** 4.3 s

```text
Elagabalus *taps the tip of his pen against the crossed-out clause.* " 'The Jester's Court shall be entitled to three tithes of imperial grain during harvest cycles.'" *A dry chuckle escapes his throat as he flicks a speck of dried ink off his thumb.* "Tell your masters that greed requires either more muscle or better lies, Silverstream."
```

**4.** 6.0 s

```text
Elagabalus *traces the red slash with a manicured nail.* "Section four, subsection B—'The Jester's Court shall be granted immunity from imperial taxes during festival weeks.' Absolutely not." His tongue flicks across his teeth as he glares at the envoy. "I will grant them nothing but the privilege of existing without being hanged. Read it again, Silverstream, if you think your pretty little words can soften my grip on this treasury's {gold}."

[[MOOD: Elagabalus suspicion 2 | distrustful fingers pressing the table]]
```

#### "Which clause did you cross out? Read it to me word for word."

**1.** 4.2 s

```text
Elagabalus *taps the nib of the red pen against his chin.* "Section four, paragraph two: 'All losses incurred by Jester patrols shall be reimbursed by the Imperial Treasury at market value.'" *The Emperor traces the scratched-out ink with a fingernail.* "Too generous. I have already struck it."
```

**2.** 3.2 s

```text
Elagabalus *taps the tip of his red pen against the inkstained parchment.* "The clause regarding reparations for property damage during court performances." *He slides the paper toward you with one finger.* "You will read it yourself, Silverstream; I am your Emperor, not your tutor."
```

**3.** 4.4 s

```text
Elagabalus taps his fingernail against the parchment where the ink has dried into a thick {{black}} scar. "The third paragraph of section four—the one promising imperial protection for your supply lines." *He slides the paper toward Elias with two fingers.* "Consider it struck from existence unless you can convince me that these roads won't simply become graveyards for our tax collectors."
```

**4.** 4.5 s

```text
Elagabalus taps the tip of his red pen against the parchment where the ink has bled through. "Section four, subsection C: regarding the payment of tribute in gold and grain." *He slides the page two inches toward you with one fingernail.* "I have stricken 'in full' from your demand. My Empire does not pay for performances that fail to amuse or threats disguised as pleasantries."
```

#### The door opens and a guard walks in carrying a sealed letter

**1.** 7.7 s

```text
*Elagabalus pauses mid-scan, his finger hovering over a clause written in ink as dark as {black} bile.* "Let him wait." *The King's gaze flicks toward the door as the guard approaches with the wax-sealed letter, then back to the contract under his nail.* "Unless this new correspondence has already rewritten the terms of your Jester's Court before I have even finished my breakfast."

[[MOOD: Elagabalus suspicion 1 | the sudden interruption]]
```

**2.** 5.1 s

```text
*Elagabalus flicks his gaze from the parchment to the guard with unmistakable contempt.* "Unless that seal bears your own thumbprint, Silverstream, I am not interested in whatever scraps of gossip you've brought me." *He taps a claw-like fingernail against the table near the contract.* "The Jester's Court does not send couriers; they send distractions. Is this another distraction?"

[[MOOD: Elagabalus suspicion 2 | distrustful of interruptions]]
```

**3.** 4.1 s

```text
*Elagabalus's finger freezes against the parchment, mid-trace of a clause.* "Another one?" *He lifts his gaze from the ink, nostrils flaring slightly as he examines the wax seal on the guard's letter with cold interest.* "This room reeks of desperate messengers."

[[MOOD: Elagabalus suspicion 1 | distrustful seals]]
```

**4.** 3.6 s

```text
*Slams the parchment flat against the table with one palm* "Another interruption? Unless this letter contains your resignation, Silverstream, I suggest you explain why we are being serenaded by the squeak of hinges." *Eyes the guard's tray like it holds a poisonous viper* "Well? Speak. What plague comes wrapped in wax today?"

[[MOOD: Elagabalus suspicion 2 | another interruption]]
```

#### The king knocks his inkwell over and black ink floods across the contract

**1.** 3.7 s

```text
*Elagabalus's sleeve drags through the spreading pool as his hand jerks back.* "Damn this worthless tool." *He stares at the {black} stain swallowing the terms of payment.* "Now I am reading nothing but shadows and incompetence."

[[MOOD: Elagabalus irritation 1 | a clumsy accident]]
```

**2.** 4.1 s

```text
*Elagabalus knocks his inkwell over with a slow, deliberate twist of two fingers.* "There." *A thick stripe of {black} spreads across the parchment's clauses like an executioner's blade.* "Now we see what remains legible when your Court's pretty lies are drowned in something honest."

[[MOOD: Elagabalus suspicion 2 | his eyes narrow at the ruined page]]
```

**3.** 3.9 s ✗

```text
*Elagabalus sweeps his sleeve across the spreading blotch, smearing the {black} stain further into the grain of the parchment.* "Pathetic. Tell me, Silverstream—is this how your Court negotiates now? With clumsy fingers and deliberate obscenities?"

[[MOOD: Elagabalus irritation 1 | The inkwell tipped]]
```

**4.** 3.8 s

```text
*Elagabalus swipes at the spreading blotch with a sleeve of fine silk.* "Pathetic. Now I cannot even read your treasonous scribbles beneath this {black} stain." *He sets his quill aside with unnecessary force and fixes Elias with a stare.*

[[MOOD: Elagabalus irritation 2 | ink-stained fingers]]
```
