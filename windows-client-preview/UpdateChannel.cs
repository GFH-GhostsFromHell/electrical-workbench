namespace Workbench.WindowsPreview;

// Build-time trust anchors. Keep empty for unsigned development builds.
// Set only in an explicitly approved signed release; never put private keys or tokens here.
internal static class UpdateChannel
{
    internal const string ManifestUrl = "";
    internal const string ManifestPublicKeySpkiBase64 = "";
    internal const string PublisherCertificateSha256 = "";
    internal static UpdateTrust Trust => new(ManifestUrl, ManifestPublicKeySpkiBase64, PublisherCertificateSha256);
}
