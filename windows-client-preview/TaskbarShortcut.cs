using System.IO;
using System.Runtime.InteropServices;
using System.Runtime.InteropServices.ComTypes;
using System.Text;
using System.Text.RegularExpressions;

namespace Workbench.WindowsPreview;

// Repairs this app's own taskbar pin. Installers up to 0.8.11 pointed shortcuts at an icon that Windows Installer keeps
// per version, C:\Windows\Installer\{version code}\Workbench.exe. Each update deleted it, so a pinned button turned white.
internal static partial class TaskbarShortcut
{
    internal sealed record Link(string Target, string Icon, string Description);

    [GeneratedRegex(@"\\Installer\\\{[0-9A-Fa-f-]{36}\}\\Workbench\.exe$", RegexOptions.IgnoreCase)] private static partial Regex OldIcon();
    /// True only for a shortcut to this app that still uses the per-version icon. A person's own icon choice is left alone.
    internal static bool NeedsRepair(string name, Link link, string app)
    {
        bool stale = OldIcon().IsMatch(link.Icon) || OldIcon().IsMatch(link.Target);
        bool ours = string.Equals(link.Target, app, StringComparison.OrdinalIgnoreCase) || name.StartsWith("Electrical Workbench", StringComparison.OrdinalIgnoreCase) || link.Description.StartsWith("Electrical Workbench for Windows", StringComparison.OrdinalIgnoreCase);
        return stale && ours;
    }
    internal static string PinnedFolder => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "Microsoft", "Internet Explorer", "Quick Launch", "User Pinned", "TaskBar");

    internal static int Repair(string folder, string app)
    {
        if (!Directory.Exists(folder)) return 0; int repaired = 0;
        foreach (var file in Directory.GetFiles(folder, "*.lnk"))
        {
            try
            {
                if (!NeedsRepair(Path.GetFileNameWithoutExtension(file), Read(file), app)) continue;
                Write(file, app, app); repaired++;
                var path = Marshal.StringToHGlobalUni(file); try { SHChangeNotify(0x2000, 0x0005, path, IntPtr.Zero); } finally { Marshal.FreeHGlobal(path); }
            }
            catch (Exception e) when (e is COMException or IOException or UnauthorizedAccessException) { }
        }
        if (repaired > 0) SHChangeNotify(0x08000000, 0, IntPtr.Zero, IntPtr.Zero); // redraw icons
        return repaired;
    }

    internal static Link Read(string file)
    {
        var shell = (IShellLinkW)new ShellLink();
        try
        {
            ((IPersistFile)shell).Load(file, 0); StringBuilder target = new(1024), icon = new(1024), about = new(1024);
            shell.GetPath(target, target.Capacity, IntPtr.Zero, 4); shell.GetIconLocation(icon, icon.Capacity, out _); shell.GetDescription(about, about.Capacity);
            return new(Environment.ExpandEnvironmentVariables(target.ToString()), Environment.ExpandEnvironmentVariables(icon.ToString()), about.ToString());
        }
        finally { Marshal.FinalReleaseComObject(shell); }
    }
    // A new, ordinary shortcut: the program's own path and icon, which stay the same in every version.
    internal static void Write(string file, string app, string icon)
    {
        var shell = (IShellLinkW)new ShellLink();
        try { shell.SetPath(app); shell.SetWorkingDirectory(Path.GetDirectoryName(app)!); shell.SetDescription("Electrical Workbench for Windows"); shell.SetIconLocation(icon, 0); ((IPersistFile)shell).Save(file, true); }
        finally { Marshal.FinalReleaseComObject(shell); }
    }

    [DllImport("shell32.dll")] private static extern void SHChangeNotify(int what, uint flags, IntPtr first, IntPtr second);
    [ComImport, Guid("00021401-0000-0000-C000-000000000046")] private class ShellLink { }
    // Every method is listed because COM finds them by position.
    [ComImport, Guid("000214F9-0000-0000-C000-000000000046"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    private interface IShellLinkW
    {
        void GetPath([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder file, int size, IntPtr data, uint flags);
        void GetIDList(out IntPtr list);
        void SetIDList(IntPtr list);
        void GetDescription([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder text, int size);
        void SetDescription([MarshalAs(UnmanagedType.LPWStr)] string text);
        void GetWorkingDirectory([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder folder, int size);
        void SetWorkingDirectory([MarshalAs(UnmanagedType.LPWStr)] string folder);
        void GetArguments([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder arguments, int size);
        void SetArguments([MarshalAs(UnmanagedType.LPWStr)] string arguments);
        void GetHotkey(out short key);
        void SetHotkey(short key);
        void GetShowCmd(out int show);
        void SetShowCmd(int show);
        void GetIconLocation([Out, MarshalAs(UnmanagedType.LPWStr)] StringBuilder path, int size, out int index);
        void SetIconLocation([MarshalAs(UnmanagedType.LPWStr)] string path, int index);
        void SetRelativePath([MarshalAs(UnmanagedType.LPWStr)] string path, uint reserved);
        void Resolve(IntPtr window, uint flags);
        void SetPath([MarshalAs(UnmanagedType.LPWStr)] string file);
    }
}
