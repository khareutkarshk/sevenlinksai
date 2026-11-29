# Photos: what to license

The page is set on a night shift (direction "The floor at 3 a.m.", `.impeccable/surfaces/index-html.md`),
so every photograph is a real night-time contact-center moment with Indian agents. Until licensed, the
page shows iStock's watermarked previews (comps) from `media-src/comps/`, which git ignores and which
must not go live.

**To swap in a licensed file:** download the largest size, save it under the name in the first column
inside `media-src/licensed/`, then run `pnpm media` and `./scripts/og.sh`. The page needs no change.

| Save as (`media-src/licensed/`) | Where it shows | iStock | Alternate if unavailable |
| --- | --- | --- | --- |
| `night-floor.jpg` | Hero: the night floor under the live board | [2293977164](https://www.istockphoto.com/photo/focused-young-man-working-late-at-desk-with-computer-in-dim-office-gm2293977164-705837987) (Signature, 7647 × 5100) | [1062410952](https://www.istockphoto.com/photo/asian-technical-support-team-working-night-shift-in-call-center-gm1062410952-284034107) |
| `night-lamp.jpg` | "People who know your product", wide | [1008108172](https://www.istockphoto.com/photo/male-asian-customer-service-telemarketers-working-night-shift-in-call-center-gm1008108172-271944893) (Essentials, 6016 × 4016) | [1062410952](https://www.istockphoto.com/photo/asian-technical-support-team-working-night-shift-in-call-center-gm1062410952-284034107) |
| `night-smile.jpg` | The closing "Tell us about your customers" | [2153419944](https://www.istockphoto.com/photo/happy-woman-call-center-and-communication-at-night-in-office-for-customer-service-gm2153419944-574357896) (Essentials, 4096 × 2160) | [1027020150](https://www.istockphoto.com/photo/asian-male-customer-service-operators-working-night-shift-in-call-center-gm1027020150-275376811) |

Crops are set in `scripts/media.py`; an alternate may need its crop nudged.

**Later, ideally:** a short night-shift shoot on the real SevenLinks floor in Mumbai, framed the same way
(one lit desk, a colleague in the dark, a smile at the end of a call), would replace all three.

## Finding more

`scripts/istock.py` searches iStock and builds numbered contact sheets. Run it from a scratch folder:

```bash
python3 -I /path/to/sevenlinks-ai/scripts/istock.py search night "call center night shift" \
  --param ethnicity=southasian --pages 2
python3 -I /path/to/sevenlinks-ai/scripts/istock.py sheet night --count 30
```

Add `--film` for video. Useful filters: `ethnicity=southasian`, `compositions=candid` (drops posed
"smiling at camera with a headset" shots), `numberofpeople=one`, `orientations=horizontal`.
