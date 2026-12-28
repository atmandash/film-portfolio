// Finds the facial landmarks in a cut-out portrait and prints them as JSON (0..1, y down).
import Vision
import CoreImage
import Foundation
let ci = CIImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))!
let flat = ci.composited(over: CIImage(color: CIColor(red: 0.6, green: 0.6, blue: 0.62)).cropped(to: ci.extent))
let r = VNDetectFaceLandmarksRequest(); r.constellation = .constellation76Points
try VNImageRequestHandler(ciImage: flat).perform([r])
guard let f = r.results?.first, let l = f.landmarks else { print("{}"); exit(1) }
let size = CGSize(width: 1, height: 1)
func pts(_ x: VNFaceLandmarkRegion2D?) -> [[Double]] { (x?.pointsInImage(imageSize: size) ?? []).map { [Double($0.x), 1 - Double($0.y)] } }
let out: [String: Any] = ["box": [f.boundingBox.minX, 1 - f.boundingBox.maxY, f.boundingBox.width, f.boundingBox.height], "yaw": f.yaw?.doubleValue ?? 0, "roll": f.roll?.doubleValue ?? 0, "pitch": f.pitch?.doubleValue ?? 0,
  "jaw": pts(l.faceContour), "nose": pts(l.nose), "crest": pts(l.noseCrest), "leftEye": pts(l.leftEye), "rightEye": pts(l.rightEye), "leftBrow": pts(l.leftEyebrow), "rightBrow": pts(l.rightEyebrow), "lips": pts(l.outerLips), "mid": pts(l.medianLine)]
print(String(data: try JSONSerialization.data(withJSONObject: out), encoding: .utf8)!)
