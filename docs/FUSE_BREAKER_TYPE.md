# Fuse and breaker type

`/fuse-selector.html` picks the kind of device after another worksheet has worked out the size. It never changes the size. Engine: `fuse-math.js`. Pictures: `fuse-selector.js`. Page: `utility-tools.js`.

**Status: unverified planning help.** No licensed 2024 Code book was used. Check every rule below against one before removing any warning.

## Rules used
| Point | Rule | Where it came from |
| --- | --- | --- |
| Interrupting rating at least the available fault current | 14-012 | IAEI Canada column; Eaton Bussmann handbook 10892 (2018 CE Code) |
| Class H up to 10 kA; CA, CB, CC, G, J, K, L, R, T, HRCI-MISC in its place; C and HRCII-MISC only with other overload protection | 14-212 | 2012 edition text and search excerpts of 2024 wording. Eaton handbook lists the same classes |
| Class C held to 85% of the largest fuse permitted | 14-212 | 2012 edition only. **Not confirmed for 2024** |
| Plug fuses 30 A or less, 125 V between conductors or 150 V to ground, non-interchangeable | 14-202, 14-204, 14-208 | IAEI Canada guide; 2024 excerpt for 14-204 and 14-208 |
| D (time-delay) and P (low-melting-point) marks; cycling loads over 50% | 14-200, 14-610 | Electrical Industry Canada guide, 26th edition |
| Motor sizes depend on fuse speed | Table 29 | IAEI Canada article. The table is not stored here |
| Instantaneous-trip breakers | 28-210 | Electrical Industry Canada guide, Section 28 |

Ontario amendments were not checked.

## Class data
Amp ranges, voltage and interrupting ratings: Mersen Canada fuse summary (AP 4), Eaton handbook 10892 and data sheets, Littelfuse class guide. Lengths and diameters: Mersen UL/CSA catalogue, Class R, J, T and L; Class G from the Bussmann SC sheet. Class CC uses the common 1.5 × 0.41 in size and was not re-checked. Class C, CF and plug fuses are drawn as shapes only, and the page says so. Makers may mark some fuses higher than the figures used, for example 300 kA; the lower class figure is used.

Example fuses are catalogue series names seen in those sources, not a stock check or an endorsement.

## App decisions, not Code
- The order of recommendation: current-limiting classes that keep wrong fuses out come first.
- The list of common breaker interrupting ratings.
- Class H, K5 and plug fuses are recommended only when the holder leaves nothing better.

## Handing over a size
Worksheets link to `#task=motor&amps=60&sized=td`. The values show but do not replace remembered inputs. Links exist on the AC motor and transformer worksheets (`calculators.html`) and on circuit sizing. Voltage is carried only for 120 V and 480 V, because 208, 240 and 600 V do not say whether there is a neutral. DC motors have no link: the page is for AC.

Not linked yet: guided calculators, refrigeration (the nameplate decides), motor groups, welders, capacitors, the one-line drawing, and the native Android and iPhone sizing screens.
