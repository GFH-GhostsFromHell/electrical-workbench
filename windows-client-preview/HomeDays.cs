using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace Workbench.WindowsPreview;

/// <summary>The job sites Home shows, one a day. home-day.js, HomeScene.kt and WorkbenchRoot.swift keep the same order,
/// so every app shows the same place on the same day. Pictures: scripts/build-home-days.py.</summary>
internal static class HomeDays
{
    internal static readonly string[] Places = ["nuclear", "winery", "highrise", "satellite", "hospital", "mine", "school", "switchyard", "care", "solar", "factory", "water"];
    /// <summary>Whole days on this computer's calendar, so a clock change never skips or repeats a picture.</summary>
    internal static string Place(DateTime now) => Places[(now.Date - new DateTime(1970, 1, 1)).Days % Places.Length];
    internal static string File(DateTime now, string theme) => "HomeDays/" + Place(now) + "-" + (theme is ("midnight" or "workshop") ? theme : "daylight") + ".jpg";
}

public partial class MainWindow
{
    // Checked every minute, so an open window changes at midnight and after the computer has slept.
    private readonly DispatcherTimer _homeDay = new() { Interval = TimeSpan.FromMinutes(1) };
    private string _homeTheme = "daylight";
    private void FollowHomeDay() { _homeDay.Tick += (_, _) => ShowHomeDay(DateTime.Now); _homeDay.Start(); Closed += (_, _) => _homeDay.Stop(); }
    private void ShowHomeDay(DateTime now)
    {
        var picture = HomeDays.File(now, _homeTheme);
        if (HomePicture.Tag as string == picture) return;
        HomePicture.Background = new ImageBrush(new BitmapImage(new Uri("pack://application:,,,/" + picture))) { Stretch = Stretch.UniformToFill, AlignmentX = AlignmentX.Right, AlignmentY = AlignmentY.Top };
        HomePicture.Tag = picture;
    }
}
