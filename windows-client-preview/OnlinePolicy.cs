namespace Workbench.WindowsPreview;

// Exact limits for the signed-in workspace. The portal remains the only authority for accounts, plans and data.
public static class OnlinePolicy
{
    public const string Host = "remote-javafx-portal.onrender.com";
    public const string Origin = "https://" + Host;
    // Existing portal sign-in and "Ask ChatGPT" connection pages. The address is always shown above the page.
    private static readonly HashSet<string> SignInHosts = new(StringComparer.Ordinal) { "accounts.google.com", "auth.openai.com" };
    private static readonly HashSet<string> SafeExtensions = new(StringComparer.OrdinalIgnoreCase) { ".pdf", ".csv", ".json", ".txt", ".html", ".svg", ".png", ".jpg", ".jpeg", ".xlsx", ".md" };
    public const int MaxRequestBytes = 16 * 1024 * 1024, MaxResponseBytes = 64 * 1024 * 1024;

    private static Uri? Https(string? raw) => Uri.TryCreate(raw, UriKind.Absolute, out var u) && u.Scheme == "https" && u.IsDefaultPort && u.UserInfo.Length == 0 ? u : null;
    public static bool IsPortal(string? raw) => Https(raw)?.Host == Host;
    public static bool PageAllowed(string? raw) => Https(raw) is { } u && (u.Host == Host || SignInHosts.Contains(u.Host));
    public static bool ExternalAllowed(string? raw) => Https(raw) is not null;
    public static string? AddressHost(string? raw) => Https(raw)?.Host;

    // Public pages say nothing about whether someone is signed in.
    public static bool IsSignInPage(string? raw) => IsPortal(raw) && new Uri(raw!).AbsolutePath is ("/" or "/index.html");
    public static bool IsPublicPage(string? raw) => IsPortal(raw) && new Uri(raw!).AbsolutePath is ("/" or "/index.html" or "/account.html" or "/account-deletion.html" or "/privacy.html" or "/support.html");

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

    public enum Api { Refused, Public, Profile, Calculator, Sync }
    // The only portal services a packaged worksheet can reach, and only with these methods.
    public static Api Classify(string method, string? raw)
    {
        if (raw is null || !raw.StartsWith(PreviewPolicy.Origin + "/api/", StringComparison.Ordinal)) return Api.Refused;
        var path = raw[PreviewPolicy.Origin.Length..];
        bool get = method == "GET", post = method == "POST";
        if (path is "/api/public/news/electrical" or "/api/public/build-info") return get ? Api.Public : Api.Refused;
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
