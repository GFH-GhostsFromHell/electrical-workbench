# Lightning tracker

`/lightning.html`. Arithmetic and rules: `lightning-math.js`. Page: `lightning.js`.

## Data
| What | Source | Terms |
| --- | --- | --- |
| Lightning | Environment and Climate Change Canada GeoMet, `Lightning_2.5km_Density`, every 10 minutes, last 3 hours | Data Server End-use Licence: commercial use allowed, attribution required, no implied endorsement |
| Rain radar | Same service, `RADAR_1KM_RRAI`, every 6 minutes | Same |
| Map | Natural Resources Canada CBMT, web Mercator tiles | Open Government Licence - Canada |

- These are squares about 2.5 km wide, not single strikes. The page never calls them strikes or counts them.
- Blitzortung and LightningMaps, which many trackers use, forbid commercial use and use for protecting life. Do not add them. Single strikes within seconds need a paid service and the owner's approval.

## Safety rules in the code
- A missing, failed or old picture (over 30 minutes) shows "Lightning data not available", never "none".
- Lightning seen in any loaded picture of the last 30 minutes counts, even if a newer picture is missing.
- Distance is to the near side of the square, rounded down.
- Playback changes the map only. The headline always uses the newest data.
- The alarm works only while the page is open, starts off each time, and says so when it cannot see. There is no background alert: the data arrives minutes late, and a silent phone could be taken as safe.
- The stand-down timer starts only when a person presses a button. Its end is not permission to restart.
- The 30 km default is this app's choice. The site procedure decides.

## Privacy
The site stays on the device. Requests carry a 500 km square centred on it and map tile numbers, so the services can work out the approximate position. No account detail is sent.

## Windows
Pages cannot reach the internet, so the app fetches the pictures itself (`OnlinePolicy.WeatherUrl`): fixed names and checked whole numbers only, no cookie, and the answer must really be a picture.

## Not verified
The live weather service could not be reached from the build environment. Requests follow its published capabilities, and tests use made-up storms. Check it once on a real device, ideally with a storm somewhere in Canada.
