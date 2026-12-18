import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock
from xml.etree import ElementTree
import zipfile
from aps_probe import activity, discover, package, ProbeError, ROOT

class ProbeTests(unittest.TestCase):
    def test_missing_config_no_request(self):
        send = Mock()
        with self.assertRaises(ProbeError):
            discover({},send)
        send.assert_not_called()
    def test_paged_discovery(self):
        send = Mock(side_effect=[{"access_token":"mock-token"},
            {"data":["Autodesk.AutoCAD+25"],"paginationToken":"a&b"},
            {"data":["Autodesk.Revit+2025","Autodesk.Revit+2026"],"paginationToken":""}])
        result = discover({"APS_CLIENT_ID":"mock","APS_CLIENT_SECRET":"mock-secret"},send)
        self.assertTrue(result["prototypeEngineAvailable"])
        self.assertEqual(len(result["revitEngines"]),2)
        self.assertNotIn("mock",json.dumps(result))
        self.assertTrue(send.call_args.args[0].endswith("?page=a%26b"))
    def test_missing_engine(self):
        send = Mock(side_effect=[{"access_token":"mock"},{"data":["Autodesk.Revit+2026"]}])
        self.assertFalse(discover({"APS_CLIENT_ID":"id","APS_CLIENT_SECRET":"secret"},send)["prototypeEngineAvailable"])
    def test_bad_pagination(self):
        send = Mock(side_effect=[{"access_token":"mock"},{"data":[],"paginationToken":"same"},{"data":[],"paginationToken":"same"}])
        with self.assertRaises(ProbeError):
            discover({"APS_CLIENT_ID":"id","APS_CLIENT_SECRET":"secret"},send)
    def test_activity_manifest(self):
        data = activity("test-owner","dev")
        self.assertEqual(data["parameters"]["outputPdf"]["localName"],"electrical-route-concept.pdf")
        self.assertEqual(data["parameters"]["inputJson"]["localName"],"ewb-route.json")
        self.assertNotIn("/i ",data["commandLine"][0])
        manifest = ElementTree.parse(ROOT/"appbundle/EwbRoute.bundle/Contents/EwbCloudRoute.addin")
        self.assertEqual(manifest.find(".//FullClassName").text,"ElectricalWorkbench.Revit.CloudEntry")
        self.assertEqual(manifest.find(".//AddIn").attrib["Type"],"DBApplication")
        with self.assertRaises(ProbeError):
            activity("bad owner","dev")
    def test_native_activity_is_isolated(self):
        data = activity("test-owner","dev",native=True)
        self.assertEqual(data["id"],"EwbNativeRouteZip")
        self.assertEqual(data["appbundles"],["test-owner.EwbNativeRoute+dev"])
        self.assertIn("appbundles[EwbNativeRoute]",data["commandLine"][0])
        self.assertEqual(data["parameters"]["outputZip"]["localName"],"electrical-route-native.zip")
        self.assertNotIn("outputPdf",data["parameters"])

    def test_connected_activity_is_isolated(self):
        data = activity("test-owner","dev",connected=True)
        self.assertEqual(data["id"],"EwbConnectedRouteZip")
        self.assertEqual(data["appbundles"],["test-owner.EwbConnectedRoute+dev"])
        self.assertIn("appbundles[EwbConnectedRoute]",data["commandLine"][0])
        self.assertIn("outputZip",data["parameters"])
        with self.assertRaises(ProbeError):
            activity("test-owner","dev",native=True,connected=True)

    def test_package_excludes_revit_binaries(self):
        with TemporaryDirectory() as tmp:
            root=Path(tmp)
            build=root/"build"; build.mkdir()
            out=root/"bundle.zip"
            with self.assertRaises(ProbeError):
                package(build,out)
            (build/"EwbCloudRoute.dll").write_bytes(b"TEST ONLY")
            (build/"RevitAPI.dll").write_bytes(b"NOT INCLUDED")
            package(build,out)
            with zipfile.ZipFile(out) as z:
                self.assertIn("EwbRoute.bundle/Contents/EwbCloudRoute.dll",z.namelist())
                self.assertNotIn("EwbRoute.bundle/Contents/RevitAPI.dll",z.namelist())
            with self.assertRaises(ProbeError):
                package(build,out)
if __name__ == "__main__":
    unittest.main()
