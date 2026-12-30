# Toronto weather on sign-in

The picture behind sign-in on the website, Android, iPhone and Windows follows the weather in Toronto.

- The server reads Toronto's current conditions from Environment and Climate Change Canada every 10 minutes (`TorontoWeatherService`) and serves them at `/api/public/weather`. Visitors and apps ask only our server. No location or personal data is used or sent.
- `sky` is `clear`, `cloudy`, `fog`, `rain` or `snow`. Partly cloudy counts as clear, a thunderstorm as rain, mixed rain and snow as snow, haze and smoke as fog. The words shown are the official ones.
- A report older than 3 hours, a failed request or no internet gives `sky: null`: the plain picture and no words.
- The picture follows the chosen theme. On the Daylight and Warm Workshop pictures the sun is not drawn at night. On the Midnight picture clear weather is a moon at any hour, with darker haze and paler rain. High Contrast shows the words without a picture.
- Only rain and snow move. They hold still when the person has turned animation off, and stop when the page is hidden.
- The drawing is code, in `index.html`, `SignInWeather.kt`, `SignInWeather.swift` and `SignInSky.cs`, with the same numbers in all four. Change them together.
- The [data licence](https://eccc-msc.github.io/open-data/licence/readme_en/) allows commercial use and asks for the source to be named, so keep "Environment Canada" in the line.
- The service marks this collection as experimental. If its format changes, the picture goes back to plain and the server log says the weather is unavailable.
