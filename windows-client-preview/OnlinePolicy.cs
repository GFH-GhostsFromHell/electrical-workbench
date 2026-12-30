namespace Workbench.WindowsPreview;

// Exact limits for the signed-in workspace. The portal remains the only authority for accounts, plans and data.
public static class OnlinePolicy
{
    public const string Host = "electricalworkbench.ca";
    public const string Origin = "https://" + Host;
    // The address used before electricalworkbench.ca. It is the same service, and only a sign-in saved under it is still accepted.
    public const string FormerOrigin = "https://remote-javafx-portal.onrender.com";
    // Existing portal sign-in and "Ask ChatGPT" connection pages. The address is always shown above the page.
    private static readonly HashSet<string> SignInHosts = new(StringComparer.Ordinal) { "accounts.google.com", "auth.openai.com" };
    private static readonly HashSet<string> SafeExtensions = new(StringComparer.OrdinalIgnoreCase) { ".pdf", ".csv", ".json", ".txt", ".html", ".svg", ".png", ".jpg", ".jpeg", ".xlsx", ".xml", ".md" };
    public const int MaxRequestBytes = 16 * 1024 * 1024, MaxResponseBytes = 64 * 1024 * 1024;

    private static Uri? Https(string? raw) => Uri.TryCreate(raw, UriKind.Absolute, out var u) && u.Scheme == "https" && u.IsDefaultPort && u.UserInfo.Length == 0 ? u : null;
    public static bool IsPortal(string? raw) => Https(raw)?.Host == Host;
    public static bool PageAllowed(string? raw) => Https(raw) is { } u && (u.Host == Host || SignInHosts.Contains(u.Host));
    public static bool ExternalAllowed(string? raw) => Https(raw) is not null;
    public static string? AddressHost(string? raw) => Https(raw)?.Host;

    // Public pages say nothing about whether someone is signed in.
    public static bool IsSignInPage(string? raw) => IsPortal(raw) && new Uri(raw!).AbsolutePath is ("/" or "/index.html");
    public static bool IsPublicPage(string? raw) => IsPortal(raw) && new Uri(raw!).AbsolutePath is ("/" or "/index.html" or "/account.html" or "/account-deletion.html" or "/privacy.html" or "/support.html" or "/terms.html" or "/downloads.html" or "/testers.html" or "/privacy" or "/support" or "/terms" or "/downloads" or "/testers");

    // Portal sign-in always lands on portal.html. Continue to the page that was asked for, once.
    public static string? AfterSignIn(string? arrived, string? pending) =>
        pending is not null && IsPortal(arrived) && new Uri(arrived!).AbsolutePath == "/portal.html" && !pending.StartsWith("/portal.html", StringComparison.Ordinal) ? pending : null;

    // A local worksheet linked to a portal page that is not packaged. Returns its path, or null.
    public static string? OnlinePathFor(string? raw)
    {
        if (raw is null || !raw.StartsWith(PreviewPolicy.Origin + "/", StringComparison.Ordinal) || PreviewPolicy.NavigationAllowed(raw)) return null;
        var path = raw[PreviewPolicy.Origin.Length..];
        var name = path[1..].Split('?', '#')[0];
        if (!name.EndsWith(".html", StringComparison.Ordinal) || name.Length < 6 || !name[..^5].All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-')) return null;
        return PreviewPolicy.DesktopPages.Contains(name) || path.Any(c => c is < '!' or > '~') ? null : path;
    }

    public enum Api { Refused, Public, Profile, Calculator, Sync, Place, Weather, Ticket }
    // The only portal services a packaged worksheet can reach, and only with these methods.
    public static Api Classify(string method, string? raw)
    {
        if (raw is null || !raw.StartsWith(PreviewPolicy.Origin + "/api/", StringComparison.Ordinal)) return Api.Refused;
        var path = raw[PreviewPolicy.Origin.Length..];
        bool get = method == "GET", post = method == "POST";
        if (path is "/api/public/news/electrical" or "/api/public/build-info" or "/api/public/weather") return get ? Api.Public : Api.Refused;
        // Not a portal route: the app itself asks a fixed public map service.
        if (path.StartsWith("/api/desktop/", StringComparison.Ordinal)) return !get ? Api.Refused : PlaceUrl(path) is not null ? Api.Place : WeatherUrl(path) is not null ? Api.Weather : Api.Refused;
        // A report of a questionable result, which the person has read and chosen to send.
        if (path == "/api/profile/calculation-tickets") return post ? Api.Ticket : Api.Refused;
        if (path == "/api/profile") return get ? Api.Profile : Api.Refused;
        const string calc = "/api/calculators/", sync = "/api/sync/";
        if (path.StartsWith(calc, StringComparison.Ordinal))
        {
            var rest = path[calc.Length..].Split('/');
            return (get || post) && rest.Length <= 2 && rest.All(p => p.Length > 0 && p.All(c => c is >= 'a' and <= 'z' or '-')) ? Api.Calculator : Api.Refused;
        }
        if (path.StartsWith(sync, StringComparison.Ordinal))
        {
            var rest = path[sync.Length..].Split('/');
            if (rest[0].Length == 0 || !rest[0].All(char.IsAsciiLetter)) return Api.Refused;
            return (get && rest.Length == 1) || (post && rest.Length == 2 && rest[1] == "batch") ? Api.Sync : Api.Refused;
        }
        return Api.Refused;
    }

    // Finds a town or address typed in the lightning tracker. The text is decoded, checked and encoded again, so it can only ever be the search words.
    public static string? PlaceUrl(string path)
    {
        const string start = "/api/desktop/find-place?q=", towns = "/api/desktop/find-town?q=";
        bool typing = path.StartsWith(towns, StringComparison.Ordinal);
        if (!typing && !path.StartsWith(start, StringComparison.Ordinal)) return null;
        var raw = path[(typing ? towns : start).Length..];
        if (raw.Length > 1100 || !raw.All(c => char.IsAsciiLetterOrDigit(c) || "-_.~!'()*%".Contains(c))) return null;
        var text = Uri.UnescapeDataString(raw).Trim();
        if (text.Length is < 2 or > 120 || text.Any(c => char.IsControl(c) || c == '\uFFFD')) return null;
        // While someone types, only one plain word is asked for, as the start of an official place name.
        if (typing) return text.Length is >= 3 and <= 40 && text.All(char.IsAsciiLetterLower) ? "https://geolocator.api.geo.ca/?lang=en&keys=geonames&q=" + text + "*" : null;
        return "https://geolocator.api.geo.ca/?lang=en&keys=geonames,nominatim,locate,fsa&q=" + Uri.EscapeDataString(text);
    }

    // The lightning tracker's pictures: three Environment Canada layers, the Natural Resources Canada base map and the 2016 satellite mosaic by EOX.
    // Only checked whole numbers and fixed names are placed in the address.
    public static string? WeatherUrl(string path)
    {
        const string start = "/api/desktop/", wms = "https://geo.weather.gc.ca/geomet?SERVICE=WMS&VERSION=1.3.0";
        if (!path.StartsWith(start, StringComparison.Ordinal)) return null;
        var p = path[start.Length..].Split('/'); var invariant = System.Globalization.CultureInfo.InvariantCulture;
        bool Whole(string text, int low, int high, out int value) => int.TryParse(text, System.Globalization.NumberStyles.AllowLeadingSign, invariant, out value) && value >= low && value <= high && value.ToString(invariant) == text;
        string? Layer(string name) => name switch { "lightning" => "Lightning_2.5km_Density", "radar" => "RADAR_1KM_RRAI", "clouds" => "GOES-East_1km_DayVis-NightIR", _ => null };
        if (p.Length == 2 && p[0] == "weather-times" && Layer(p[1]) is { } listed) return wms + "&REQUEST=GetCapabilities&LAYER=" + listed;
        if (p.Length == 6 && p[0] == "weather" && Layer(p[1]) is { } layer && p[2].Length == 12
            && DateTime.TryParseExact(p[2], "yyyyMMddHHmm", invariant, System.Globalization.DateTimeStyles.None, out var time)
            && Whole(p[3], -20037508, 20037508, out var x) && Whole(p[4], -20037508, 20037508, out var y) && Whole(p[5], 1000, 1000000, out var half))
            return string.Create(invariant, $"{wms}&REQUEST=GetMap&LAYERS={layer}&STYLES={(p[1] switch { "radar" => "Radar-Rain", "clouds" => "", _ => "Lightning" })}&CRS=EPSG:3857&BBOX={x - half},{y - half},{x + half},{y + half}&WIDTH=640&HEIGHT=640&FORMAT=image/png&TRANSPARENT=TRUE&TIME={time:yyyy-MM-dd}T{time:HH:mm}:00Z");
        if (p.Length == 5 && p[0] == "base-map" && (p[1] is "map" or "names" or "satellite") && Whole(p[2], 3, 14, out var zoom) && Whole(p[3], 0, (1 << zoom) - 1, out var row) && Whole(p[4], 0, (1 << zoom) - 1, out var column))
            return p[1] == "satellite" ? string.Create(invariant, $"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{zoom}/{row}/{column}.jpg")
                : string.Create(invariant, $"https://maps-cartes.services.geo.ca/server2_serveur2/rest/services/BaseMaps/{(p[1] == "map" ? "CBMT_CBCT_GEOM_3857" : "CBMT_TXT_3857")}/MapServer/tile/{zoom}/{row}/{column}");
        return null;
    }

    // Local records belong to one account. A different account can use online tools but never receives them.
    public static bool SyncAllowed(string? signedIn, string? linked) =>
        !string.IsNullOrEmpty(signedIn) && !string.IsNullOrEmpty(linked) && string.Equals(signedIn, linked, StringComparison.OrdinalIgnoreCase);

    // Suggested file name only; the person always picks the location. Null means the type is not allowed.
    public static string? SafeFileName(string? suggested)
    {
        var name = (suggested ?? "").Replace('\\', '/').Split('/')[^1];
        name = new string(name.Select(c => c < ' ' || "<>:\"|?*".Contains(c) ? '-' : c).ToArray()).Trim(' ', '.');
        var dot = name.LastIndexOf('.');
        if (dot < 1 || !SafeExtensions.Contains(name[dot..])) return null;
        return name.Length <= 120 ? name : name[..(120 - (name.Length - dot))] + name[dot..];
    }
}
