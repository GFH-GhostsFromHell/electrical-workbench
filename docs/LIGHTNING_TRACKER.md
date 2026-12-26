# Lightning tracker

`/lightning.html`. Arithmetic and rules: `lightning-math.js`. Page: `lightning.js`.

## Data
| What | Source | Terms |
| --- | --- | --- |
| Lightning | Environment and Climate Change Canada GeoMet, `Lightning_2.5km_Density`, every 10 minutes, last 3 hours | Data Server End-use Licence: commercial use allowed, attribution required, no implied endorsement |
| Rain radar | Same service, `RADAR_1KM_RRAI`, every 6 minutes | Same |
| Clouds | Same service, `GOES-East_1km_DayVis-NightIR`, every 10 minutes. Shown as white where the picture is bright | Same |
| Satellite ground view | Sentinel-2 cloudless 2016 by EOX, layer `s2cloudless_3857` | CC BY 4.0: commercial use allowed with the credit shown. **Only the 2016 layer.** Layers from 2018 on are non-commercial |
| Map | Natural Resources Canada CBMT, web Mercator tiles | Open Government Licence - Canada |
| Town and address search | Natural Resources Canada Geolocator API (`geolocator.api.geo.ca`), sources geonames, nominatim, locate and fsa | Page says free for typical public, government and research use; commercial use is not mentioned. Address data partly OpenStreetMap (ODbL, credit shown). One request per press of Find. While typing: official place names only, one word at a time, after a 350 ms pause, each word asked once |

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

## Finding a place
- The lookup answers nonsense with real towns, so `places()` offers a result only when its own name holds the typed words. Nothing is set until the person picks a match and sees it on the map.
- A missing house number, an unknown street or a postal code is said in plain words.
- Known limit: merged municipalities. `123 King St W, Kincardine` comes back near Tiverton, about 10 km away. The page asks the person to check the marker.
- If the lookup is down, a short built-in list of Ontario towns still works.
- The older `geogratis.gc.ca` service stops on March 31, 2027. Do not use it.
- Not settled: ask geo@nrcan-rncan.gc.ca to confirm use inside a paid app.

## Satellite service
The licence covers the picture. EOX publishes no service promise or usage limit for its free tile server that could be found on 2026-12-25. If the app grows, ask EOX or host the 2016 tiles. When the satellite picture does not load, the map stays usable and the lightning is unaffected.

## Privacy
The site stays on the device. Requests carry a 500 km square centred on it and map tile numbers, so the services can work out the approximate position. The town or address typed is sent to Natural Resources Canada when Find is pressed, and the longest word while a town name is typed (never a house number). Recent sites (up to five) stay on the device. No account detail is sent.

## Windows
Pages cannot reach the internet, so the app fetches the pictures itself (`OnlinePolicy.WeatherUrl`): fixed names and checked whole numbers only, no cookie, and the answer must really be a picture. Place searches go through `OnlinePolicy.PlaceUrl` the same way and must return a list.

## Checked against the live service
On 2026-12-25, from a browser on the owner's PC: the time lists parse, both layers answer in web Mercator with the styles used here, and a page may read the pictures (`Access-Control-Allow-Origin: *`). The newest lightning picture was about 13 minutes old.

## Not verified
The cloud and satellite layers also answered from that PC. There was no lightning in Canada that day, so real lightning has not been seen on the page. Tests use made-up storms. Compare it with the official map during the first real storm. Not tried on a phone.
