# Supercar wheel detail notes

This batch calibrates the Valkyrie (ID 23), LaFerrari (ID 28) and 458 Italia (ID 34), plus the distant wheels on the Senna (ID 25), Chiron Super Sport (ID 27), Huayra BC (ID 30) and McLaren F1 (ID 31). The game catalog supplies tire and brake dimensions. Wheel-face contours and small emblems are visual approximations.

## Aston Martin Valkyrie

- Aston Martin's official [Valkyrie model page](https://www.astonmartin.com/en/models/valkyrie) specifies seven-spoke, satin-black magnesium wheels with satin Zaffre Blue centers. It lists 20 × 9.5 in front and 21 × 11.5 in rear.
- The model now uses seven tapered, dished spokes with narrow raised edge ribs, an enlarged outer flare, dark magnesium finish and blue center hardware. The rear lip follows its larger 21-inch rim.
- The distant mesh carries a blue center dot so the Zaffre center remains distinguishable as the wheel shrinks.
- The rim profile is based on the official description and imagery; exact spoke section dimensions and hub emblem shape are approximated.

## Ferrari 458 Italia

- The 458 Italia uses carbon-ceramic discs measuring 398 × 36 mm at the front and 360 × 32 mm at the rear. [RacingBrake](https://racingbrake.com/fer-crk-394-360/) identifies these as the OE front and stock-size rear dimensions. Its 394 mm front and 390 mm rear options are aftermarket sizes.

- [Car and Driver's 458 Italia specifications](https://www.caranddriver.com/ferrari/458/specs) give 20 × 8.5 in front and 20 × 10.5 in rear alloy wheels. The car uses five-spoke star wheels; production wheel variants can differ by year and option.
- The model has five broad, sculpted spokes, a shallow machined face line, silver alloy finish, and a round yellow cap with a simplified black prancing-horse mark.
- The distant mesh keeps the yellow wheel-center color; the horse detail drops out at that level of detail.
- Spoke and cap details are geometry approximations; they do not claim factory part numbers or measured spoke dimensions.

## Ferrari LaFerrari

- The [Gooding auction listing](https://www.goodingco.com/lot/2015-ferrari-laferrari/) provides reference photography of the five-spoke graphite wheel, center-lock hub and small perimeter hardware. Catalog wheel diameters are 19 in front and 20 in rear.
- The model uses five dished graphite spokes, a widened rim lip, ten small center-lock fasteners and a dark cap with a silver horse mark.
- The distant mesh keeps a dark center-lock cap, while the small fasteners and horse engraving are omitted.

## Honda NSX-R

- The project's [Honda NSX-R archive reference](https://www.honda.co.jp/auto-archive/nsx/2005/type/r-ext/index.html) informs the white wheel finish. The distant mesh uses a 12-vertex red H on the white cap. Its estimated 28 mm height follows the near wheel. The outer badge border drops out at this distance.
- Individual spoke and cap geometry are approximations from visible photos; the ten fasteners are a modeled detail rather than a verified count from manufacturer documentation.

## McLaren Senna and F1

- The [2019 Senna gallery](https://www.goodingco.com/lot/2019-mclaren-senna/) cited in the project wheel notes shows nine thin spokes with forks at the hub. Both detail levels use the same estimated sections for the forks and stem. The distant mesh retains three sections per branch and the dark center lock.
- The project notes use the F1 galleries for [chassis 031](https://www.goodingco.com/lot/1995-mclaren-f1-2/) and [chassis 062](https://www.goodingco.com/lot/1995-mclaren-f1/). The distant mesh approximates each of the five slots with two side rails. The opening spans an estimated 158–190 mm from the wheel axis. The blind groove below that radius remains a close-up detail.
- The `--distant` checks distinguish visible spokes from the recessed brake bell by depth.

## Bugatti Chiron Super Sport and Pagani Huayra BC

- [Bugatti's announcement](https://newsroom.bugatti.com/press-releases/the-bugatti-chiron-super-sport-the-quintessence-of-luxury-and-speed) describes the five Y-shaped spoke groups. Both detail levels keep the same handedness, with a main spoke offset by an estimated 22 mm and a narrow branch that curves toward the hub.
- The [Pagani Huayra BC side view](https://www.pagani.com/app/uploads/2016/11/PAC0943_Go_Aperta-1-1980x1442.jpg) cited in the project notes shows seven pairs of polished spokes. Both levels use the same estimated 24 mm center spacing. The distant wheel uses brighter face vertices and darker edges to approximate the machined bands.
- The distant hubs use vertex colors to avoid overlapping cap meshes. Distant spoke tips use a narrower section near the lip to preserve the openings when viewed at racing distances.

## Mercedes-AMG ONE and Jesko Absolut

- The [AMG ONE at Goodwood](https://commons.wikimedia.org/wiki/File:Mercedes-AMG_One_at_the_2022_Goodwood_Festival_of_Speed.jpg) shows the ten blades and the vents near the rim. The distant wheel samples five sections of each blade and preserves the side-specific orientation of the existing model.
- The [Jesko Absolut model page](https://www.koenigsegg.com/model/jesko-absolut) shows open front wheels and covered rear wheels. The model estimates panel curvature and valve relief from the project’s reference images. Each distant rear wheel now uses five separate curved surfaces and retains the valve opening. This replaces the continuous ring described in the original wheel notes.
- Both levels use the same estimated panel sections. The distant representation omits thickness and the carbon weave. The `--distant` checks sample the gaps and valve opening on both sides and axles.
- `--distant-gl` renders the isolated alloy mesh to a transparent 96 × 96 buffer on both sides and axles. It reads the alpha channel at the projected panel, vent and valve positions, in addition to the existing tire tests.

## GT3 RS and Revuelto

- The [Porsche 56P wheel photo](https://images.cloud.porsche.digital/option/2025/992850/M/56P/0?crop=16%3A9%2Csmart&format=jpg&w=960) shows seven triangular openings near the hub of the GT3 RS and fourteen spoke tips. Each distant pair now meets at the same bridge as the close model. The rear adds 4 mm of estimated dish at the spoke roots.
- The [Revuelto side view](https://www.lamborghini.com/sites/it-en/files/DAM/lamborghini/face_react/history/masterpieces/2025/04_11/masterpiece_2023_revuelto.png) shows five main spokes branching into ten tips. The model estimates the split at 148 mm. The distant mesh shares the same branch positions and adjusts for the 20-inch front and 21-inch rear rims.

## 918 Spyder, Nevera and M3 Competition

- The [2015 918 Spyder gallery](https://www.goodingco.com/lot/2015-porsche-918-spyder-1/) shows ten pairs of narrow spokes with machined faces. The distant mesh samples four sections per spoke to preserve the flared ends near the rim.
- The [Nevera side view](https://cloudfront.rimac-automobili.com/wp-content/uploads/2021/05/31101409/intro_slider_08_optimised-1600x900.jpg) shows asymmetric outer supports. Each group has two main branches and two slim braces mirrored across the car.
- The [M3 Competition photo](https://bmw.scene7.com/is/image/BMW/BMW-MY27-M3-DI24_000224697-retouched?cropN=0.543,0.49,0.128,0.14&qlt=90&wid=620&fmt=jpg) informs the ten spokes and five open bridges. The [BMW M engineering interview](https://www.bmw-m.com/en/topics/magazine-article-pool/bmw-m3-m4-brakes.html) gives 400 × 38 mm front and 380 × 28 mm rear vented carbon-ceramic discs. It confirms six-piston front calipers and rear sliding calipers. The model uses one rear piston as an approximation. The interview does not specify the rear piston count.

## CT5-V Blackwing

[Brembo's Cadillac technical release](https://www.brembo.com/en/news-archive/all-new-cadillac-ct4-v-ct5-v-blackwing-will-brake-with-brembo) specifies the optional carbon-ceramic package. Each 400 mm front disc weighs 7.5 kg and uses a six-piston caliper. Each 370 mm rear disc weighs 5.8 kg and uses a four-piston caliper. The model estimates the thicknesses at 35 and 29 mm. The wheel geometry and thermal model share the `roadDiscs[46]` specification.

## Verification

- `node wheel-check.cjs --spokes 23 28 34` samples the front and rear wheels on both sides, including the cap finish, spoke relief and lip recess. `--distant` checks spoke gaps and hub colors. `--supercar-wheels` generates a preview and `--alloy-gl` exercises these wheels in WebGL.
- The spoke geometry is shared between close and distant wheel rendering, with rear rim offsets resolved from each wheel's actual diameter.
