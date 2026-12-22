# Headed stud group calculator

Tension and shear capacity of a headed stud group cast in concrete, using the PCI Design Handbook headed stud method. It includes a live 3D view and a shear-tension interaction check.

Open `index.html` in a browser. There is no build step or server.

## Status of the equations

In the 9th edition (MNL-120-25), headed studs are in **Chapter 6, Section 6.5**. Chapter 5 covers component design. The equations here come from the published PCI method (6th and 7th editions and PCI Journal papers) and were tested against worked values from those sources. They have **not** been compared with the 9th edition text. Check the equations, φ factors and Table 6.5.2 stud dimensions against your copy before design use. A licensed engineer must review the results.

## Checks

| Tension | Shear |
| --- | --- |
| Steel | Steel |
| Concrete breakout | Front edge breakout |
| Pullout | Corner breakout |
| Side-face blowout | Side edge breakout |
| | Pryout |

Interaction: 5/3 power curve, trilinear, or both.

Not checked: plate bending, welds, compression, prying, anchor reinforcement, splitting, seismic ductility.

## Files

- `js/engine.js`: all equations, no dependencies
- `js/viewer.js`: 3D view
- `js/app.js`: inputs and results
- `vendor/three.min.js`: three.js r160 (MIT)
- `test/engine.test.js`: run with `node --test`
