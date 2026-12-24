namespace Workbench.WindowsPreview;

// Where updates come from. Only the owner's GitHub account can publish there, and publishing windows-vX.Y.Z is the rollout.
internal static class UpdateChannel
{
    internal const string Repository = "GFH-GhostsFromHell/electrical-workbench";
    // SHA-256 of the signing certificate. Set this in the first signed release: from then on every
    // later update must also carry that valid Windows signature. Never put private keys here.
    internal const string PublisherCertificateSha256 = "";
}
