"""Build allowlisted original child-theme/plugin ZIPs, never commercial packages."""
import argparse
from pathlib import Path
import re
import zipfile

from build_article_pictures import PICTURES
from build_work_scenes import WORK  # the names of the workplaces

ROOT = Path(__file__).resolve().parents[1]
# Articles written from the original reports, one per blog address.
REWRITES = (
    "ab-powerflex-drives",
    "ab-powerflex-drives-dc-injection-braking",
    "ab-powerflex-drives-ramp-settings",
    "ac-motor-drives",
    "ac-motor-drives-acceleration-and-deceleration",
    "ac-motor-maintenance",
    "cad-electrical-drawings",
    "capacitive-and-inductive-reactance",
    "current-transformer-testing",
    "dc-motor-drives",
    "dc-motor-drives-current-limiting",
    "dc-motor-drives-speed-and-timing",
    "delta-wye-transformer",
    "dielectric-absorption-test",
    "differential-pressure-level-transmitter",
    "earth-resistivity",
    "electrical-braking-of-dc-motors-with-high-inertia-load",
    "electroplating-machine",
    "electroplating-machine-presentation",
    "etap-1-introduction-to-etap",
    "etap-2-short-circuit-study",
    "etap-3-bus-fault-study",
    "etap-project-load-flow-printout",
    "etap-project-power-flow-between-buses",
    "full-voltage-manual-motor-starter",
    "gis-maps",
    "hydro-codes-home-renovation-inspection",
    "hysteresis-and-magnetic-saturation-of-a-dc-generator",
    "insulation-testing",
    "intro-to-microprocessors-elevator-controller",
    "intro-to-microprocessors-project-1",
    "load-characteristics-of-a-dc-compound-motor",
    "load-characteristics-of-a-dc-shunt-motor",
    "load-characteristics-of-dc-compound-generators",
    "load-characteristics-of-self-and-separately-excited-dc-shunt-generators",
    "load-flow-analysis",
    "magnetic-starting-and-jogging-circuits",
    "manual-motor-starter-and-automatic-control",
    "manual-motor-starter-forward-and-reverse",
    "medium-transmission-line",
    "open-delta-and-broken-delta-transformer",
    "orifice-plates",
    "oscilloscope-voltage-and-frequency-measurements",
    "overcurrent-relay-testing",
    "peak-and-rms-ac-voltages",
    "per-unit-loads",
    "phase-angle-effect-of-transformer-configurations",
    "physical-science-of-radar-signals-processing",
    "power-quality-lab-1-neutral-to-ground-voltage",
    "power-quality-lab-2-true-rms-meters-and-leakage-current",
    "power-quality-lab-3-three-phase-power-meter",
    "power-quality-lab-4-variable-speed-drives-and-harmonics",
    "power-quality-lab-6-recording-transients",
    "protection-and-control-fault-calculations",
    "residential-distribution-and-panel-survey",
    "resonance-of-a-series-rlc-circuit",
    "reversing-a-three-phase-motor",
    "reversing-a-three-phase-motor-with-a-manual-switch",
    "scada-networks",
    "sel-451-fault-protection-relays",
    "sensors",
    "series-and-parallel-inductors",
    "shunt-field-current-and-terminal-voltage-polarity-of-a-dc-generator",
    "single-phase-transformer",
    "soft-starters",
    "sorting-station-control-panel-drawings",
    "superposition",
    "synchronizing-alternators",
    "synchronous-alternator-under-balanced-load",
    "synchronous-impedance-of-an-alternator-stator",
    "the-series-rc-circuit",
    "the-series-rl-circuit",
    "the-series-rlc-circuit",
    "thermocouples-rtds-and-transmitters",
    "three-phase-alternator-at-no-load",
    "three-phase-loads",
    "three-phase-metering",
    "timing-relay-circuit",
    "transformer-acceptance-test-2019",
    "transformer-acceptance-test-2020",
    "transformer-parallel-rlc",
    "transformer-polarity-and-autotransformer",
    "transformer-saturation-curve",
    "transformer-series-rlc",
    "transformer-voltage-regulation",
    "transformer-voltage-regulation-and-efficiency",
    "transmission-line-protection",
    "two-and-three-wire-control",
    "unbalanced-transformer",
    "wye-wye-transformer",
    "zen-and-the-art-of-plc-programming",
)
PLUGIN = ROOT / "plugins" / "ewb-technical-library"
# The pictures those articles use. An unused or missing picture stops the build.
FIGURES = {name for slug in REWRITES for name in
           re.findall(r'<figure src="([a-z0-9-]+\.(?:svg|webp))"', (PLUGIN / "articles" / f"{slug}.html").read_text(encoding="utf-8"))}
PACKAGES = (
    (ROOT / "themes" / "electrical-workbench-savoy", {
        "style.css", "functions.php", "archive.php", "front-page.php", "single.php", "404.php", "magazine.js",
        "inc/magazine.php", "inc/work-motion.php", "logo.svg", "logo-light.svg",
    } | {f"scenes/{name}{size}.webp" for size in ("", "-960") for name in
         ("line", "substation", "storm", "aurora", "city", "construction", "dam", *WORK, *(f"{name}-day" for name in WORK))}
      | {f"articles/{slug}{size}.webp" for size in ("", "-800") for slug in PICTURES}),
    (ROOT / "plugins" / "ewb-technical-library", {
        "ewb-technical-library.php", "includes/drive-source.php", "includes/library-view.php", "includes/review-queue.php",
        "includes/drive-draft-import.php", "includes/source-history.php",
        "includes/article-format.php", "includes/article-review.php", "includes/docx-import.php",
        "includes/blog-setup.php", "includes/paper.php", "includes/media-audit.php", "includes/original-report.php", "includes/unreviewed-release.php", "includes/rewritten-articles.php", "paper.js",
        "vendor/pdfjs/pdf.min.js", "vendor/pdfjs/pdf.worker.min.js", "vendor/pdfjs/LICENSE",
    } | {f"articles/{slug}.html" for slug in REWRITES} | {f"figures/{name}" for name in FIGURES}),
)


def build_packages(output: Path) -> list[Path]:
    output.mkdir(parents=True, exist_ok=True)
    archives = []
    # Validate every source and destination before writing a package.
    for directory, allowed in PACKAGES:
        entries = list(directory.rglob("*"))
        if directory.is_symlink() or any(p.is_symlink() for p in entries):
            raise ValueError(f"Symlinks are forbidden: {directory.name}")
        actual = {p.relative_to(directory).as_posix() for p in entries if p.is_file()}
        if actual != allowed:
            raise ValueError(f"Unexpected package contents: {directory.name}: {actual ^ allowed}")
        archive = output / (directory.name + ".zip")
        if archive.exists() or archive.is_symlink():
            raise FileExistsError(f"Refusing to overwrite: {archive}")
        archives.append(archive)
    for (directory, allowed), archive in zip(PACKAGES, archives):
        with zipfile.ZipFile(archive, "x", zipfile.ZIP_DEFLATED) as z:
            for name in sorted(allowed):
                z.write(directory / name, f"{directory.name}/{name}")
        with zipfile.ZipFile(archive) as z:
            if z.testzip() is not None or set(z.namelist()) != {f"{directory.name}/{name}" for name in allowed}:
                raise RuntimeError(f"Package verification failed: {archive}")
    return archives


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True, help="New or empty output directory")
    for package in build_packages(parser.parse_args().output):
        print(package)
