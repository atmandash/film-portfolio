// Light baker: a small path tracer on the GPU (Metal ray tracing).
// Reads triangles, lights and sample points; writes the light arriving at every point.
// Three light groups travel separately in R, G and B, so the site can animate each one.
//
//   bake <workdir> <samples> <bounces>
//
// workdir/tris.bin    float32 x 11 per triangle: v0 v1 v2 albedo flags(1 = two-sided occluder)
// workdir/points.bin  float32 x 6 per point: position, normal (0 0 0 = a point in the air)
// workdir/scene.json  { quads:[{p,u,v,e,g}], suns:[{dir,cos,e,g}], sky:[r,g,b], cell:[x,y,z] }   g = light group 0..2
// workdir/out.bin     float32 x 12 per point: direct rgb + valid, bounced rgb + 0, mean direction + 0
import Metal
import Foundation

let source = """
#include <metal_stdlib>
#include <metal_raytracing>
using namespace metal;
using namespace metal::raytracing;

struct Quad { float4 p; float4 u; float4 v; float4 n; float4 e; };   // p.w = area, n.w = cdf inside its group
struct Params {
  uint count, spp, seed, bounces;
  uint4 start;      // first quad of each group, then the total
  float4 sunDir[3]; // one sun per group: direction towards it; w = cosine of its angular radius
  float4 sunE;      // irradiance of each group's sun, 0 = off
  float4 sky;       // radiance per group for rays that escape
  float4 cell;      // half size of a volume cell
};
struct Tri { packed_float3 a, b, c; float albedo, flags; };

inline uint pcg(thread uint &s) { uint x = s; s = s * 747796405u + 2891336453u; uint w = ((x >> ((x >> 28u) + 4u)) ^ x) * 277803737u; return (w >> 22u) ^ w; }
inline float rnd(thread uint &s) { return float(pcg(s) >> 8) * 5.9604644775390625e-08f; }
inline float3 around(float3 n, float3 l) {
  float s = n.z >= 0.0 ? 1.0 : -1.0, a = -1.0 / (s + n.z), c = n.x * n.y * a;
  float3 t = float3(1.0 + s * n.x * n.x * a, s * c, -s * n.x), b = float3(c, s + n.y * n.y * a, -n.y);
  return t * l.x + b * l.y + n * l.z;
}

typedef intersector<triangle_data> Tracer;

inline bool blocked(primitive_acceleration_structure as, float3 p, float3 d, float far) {
  Tracer i; i.assume_geometry_type(geometry_type::triangle); i.force_opacity(forced_opacity::opaque); i.accept_any_intersection(true);
  return i.intersect(ray(p, d, 0.0015, far), as).type != intersection_type::none;
}

// Light arriving straight from the lamps, one shadow ray per group plus the sun.
inline float3 direct(primitive_acceleration_structure as, constant Params &q, device const Quad *quads, float3 p, float3 n, bool air, thread uint &s, thread float3 &towards, int tries) {
  float3 sum = 0; towards = 0;
  for (int g = 0; g < 3; g++) {
    uint a = q.start[g], b = q.start[g + 1]; if (b <= a) continue;
    // Look at many points on the lamps, keep one in proportion to how much light it gives, and only then test for shadow.
    // Close to a long lamp this is the difference between grain and a clean gradient.
    float total = 0; float3 way = 0, tint = 0; float reach = 0;
    for (int m = 0; m < tries; m++) {
      float pick = rnd(s); uint k = a; while (k < b - 1 && quads[k].n.w < pick) k++;
      float pdf = quads[k].n.w - (k > a ? quads[k - 1].n.w : 0.0);
      Quad L = quads[k];
      float3 x = L.p.xyz + L.u.xyz * rnd(s) + L.v.xyz * rnd(s), d = x - p; float r2 = dot(d, d), r = sqrt(r2); d /= r;
      float cl = -dot(d, L.n.xyz), c = air ? 1.0 : dot(n, d);
      if (cl <= 0.0 || c <= 0.0 || pdf <= 0.0) continue;
      float w = c * cl * L.p.w / (max(r2, 0.01) * pdf) * (air ? 0.0795774715 : 0.318309886), t = w * max(L.e.r, max(L.e.g, L.e.b));
      if (t <= 0.0) continue; total += t;
      if (rnd(s) * total < t) { way = d; reach = r; tint = L.e.rgb * (w / t); }
    }
    if (total <= 0.0 || blocked(as, p, way, reach - 0.004)) continue;
    float3 e = tint * (total / float(tries)); sum += e; towards += way * (e.r + e.g + e.b);
  }
  for (int g = 0; g < 3; g++) if (q.sunE[g] > 0.0) {
    float z = mix(q.sunDir[g].w, 1.0, rnd(s)), f = 6.2831853 * rnd(s), h = sqrt(max(0.0, 1.0 - z * z));
    float3 d = around(q.sunDir[g].xyz, float3(cos(f) * h, sin(f) * h, z)); float c = air ? 1.0 : dot(n, d);
    if (c > 0.0 && !blocked(as, p, d, 5000.0)) { float e = q.sunE[g] * c * (air ? 0.0795774715 : 0.318309886); sum[g] += e; towards += d * e; }
  }
  return sum;
}

kernel void bake(device const packed_float3 *points [[buffer(0)]], device float4 *out [[buffer(1)]], constant Params &q [[buffer(2)]],
                 device const Quad *quads [[buffer(3)]], device const Tri *tris [[buffer(4)]], primitive_acceleration_structure as [[buffer(5)]],
                 uint id [[thread_position_in_grid]]) {
  if (id >= q.count) return;
  float3 P0 = points[id * 2], N0 = points[id * 2 + 1]; bool air = dot(N0, N0) < 0.25;
  uint s = id * 1973u + q.seed * 9277u + 26699u; pcg(s); s ^= q.seed * 0x9E3779B9u; pcg(s);
  Tracer tr; tr.assume_geometry_type(geometry_type::triangle); tr.force_opacity(forced_opacity::opaque);
  float3 light = 0, bounce = 0, dir = 0; float bad = 0;
  for (uint k = 0; k < q.spp; k++) {
    float3 p = P0, n = N0;
    if (air) p += (float3(rnd(s), rnd(s), rnd(s)) * 2.0 - 1.0) * q.cell.xyz;
    float3 to, L = direct(as, q, quads, p, n, air, s, to, 24); light += L; dir += to;
    float through = 1.0; float3 first = 0, later = 0;
    for (uint b = 0; b < q.bounces; b++) {
      float3 d;
      if (air && b == 0) { float z = 1.0 - 2.0 * rnd(s), f = 6.2831853 * rnd(s), h = sqrt(max(0.0, 1.0 - z * z)); d = float3(h * cos(f), h * sin(f), z); }
      else { float u = rnd(s), f = 6.2831853 * rnd(s), h = sqrt(u); d = around(n, float3(h * cos(f), h * sin(f), sqrt(max(0.0, 1.0 - u)))); }
      if (b == 0) first = d;
      auto hit = tr.intersect(ray(p, d, 0.0015, 5000.0), as);
      if (hit.type == intersection_type::none) { later += through * q.sky.rgb; break; }
      Tri t = tris[hit.primitive_id];
      float3 a = t.a, gn = normalize(cross(float3(t.b) - a, float3(t.c) - a));
      if (dot(gn, d) > 0.0) { if (t.flags > 0.5) gn = -gn; else { if (b == 0) bad += 1.0; break; } }
      p = p + d * hit.distance; n = gn; through *= t.albedo;
      float3 un; later += through * direct(as, q, quads, p, n, false, s, un, 4);
    }
    later = min(later, float3(6.0)); bounce += later; dir += first * (later.r + later.g + later.b);
  }
  out[id * 3] += float4(light, bad); out[id * 3 + 1] += float4(bounce, float(q.spp)); out[id * 3 + 2] += float4(dir, 0);
}
"""

struct Quad { var p, u, v, n, e: SIMD4<Float> }
struct Params { var count, spp, seed, bounces: UInt32; var start: SIMD4<UInt32>; var sun0, sun1, sun2, sunE, sky, cell: SIMD4<Float> }

let args = CommandLine.arguments, dir = args[1], samples = Int(args[2])!, bounces = Int(args[3])!
let device = MTLCreateSystemDefaultDevice()!, queue = device.makeCommandQueue()!
func file(_ n: String) -> Data { try! Data(contentsOf: URL(fileURLWithPath: dir + "/" + n)) }
func buffer(_ d: Data) -> MTLBuffer { d.withUnsafeBytes { device.makeBuffer(bytes: $0.baseAddress!, length: d.count, options: .storageModeShared)! } }

let options = MTLCompileOptions(); options.languageVersion = .version3_0
let library = try! device.makeLibrary(source: source, options: options)
let pipeline = try! device.makeComputePipelineState(function: library.makeFunction(name: "bake")!)

let triData = file("tris.bin"), triCount = triData.count / 44, tris = buffer(triData), pointData = file("points.bin"), pointCount = pointData.count / 24
let json = try! JSONSerialization.jsonObject(with: file("scene.json")) as! [String: Any]
func vec(_ a: Any?, _ w: Float = 0) -> SIMD4<Float> { let v = (a as? [NSNumber])?.map { $0.floatValue } ?? [0, 0, 0]; return SIMD4(v[0], v[1], v[2], w) }

// Lamps, sorted by group, with a power-weighted pick inside each group.
var quads: [Quad] = [], start = SIMD4<UInt32>(0, 0, 0, 0)
let list = (json["quads"] as? [[String: Any]]) ?? []
for g in 0..<3 {
  start[g] = UInt32(quads.count)
  let mine = list.filter { ($0["g"] as! NSNumber).intValue == g }
  var made: [Quad] = [], power: [Float] = []
  for q in mine {
    let u = vec(q["u"]), v = vec(q["v"]), e = (q["e"] as! NSNumber).floatValue
    let c = SIMD3(u.y * v.z - u.z * v.y, u.z * v.x - u.x * v.z, u.x * v.y - u.y * v.x), area = (c * c).sum().squareRoot(), n = c / area
    var em = SIMD4<Float>(0, 0, 0, 0); em[g] = e
    made.append(Quad(p: vec(q["p"], area), u: u, v: v, n: SIMD4(n, 0), e: em)); power.append(area * e)
  }
  let total = power.reduce(0, +); var run: Float = 0
  for i in made.indices { run += power[i] / total; made[i].n.w = i == made.count - 1 ? 1 : run }
  quads += made
}
start[3] = UInt32(quads.count)
if quads.isEmpty { quads.append(Quad(p: .zero, u: .zero, v: .zero, n: .zero, e: .zero)) }
let quadBuffer = device.makeBuffer(bytes: quads, length: quads.count * MemoryLayout<Quad>.stride, options: .storageModeShared)!

let geometry = MTLAccelerationStructureTriangleGeometryDescriptor()
// Triangles are stored 44 bytes apart with three corners each, so give the builder an index-free tight copy.
var tight = [Float](); tight.reserveCapacity(triCount * 9)
triData.withUnsafeBytes { raw in let f = raw.bindMemory(to: Float.self); for t in 0..<triCount { for k in 0..<9 { tight.append(f[t * 11 + k]) } } }
geometry.vertexBuffer = device.makeBuffer(bytes: tight, length: tight.count * 4, options: .storageModeShared)!
geometry.vertexStride = 12; geometry.triangleCount = triCount; geometry.opaque = true
let descriptor = MTLPrimitiveAccelerationStructureDescriptor(); descriptor.geometryDescriptors = [geometry]
let sizes = device.accelerationStructureSizes(descriptor: descriptor)
let accel = device.makeAccelerationStructure(size: sizes.accelerationStructureSize)!
do {
  let cb = queue.makeCommandBuffer()!, enc = cb.makeAccelerationStructureCommandEncoder()!
  enc.build(accelerationStructure: accel, descriptor: descriptor, scratchBuffer: device.makeBuffer(length: sizes.buildScratchBufferSize, options: .storageModePrivate)!, scratchBufferOffset: 0)
  enc.endEncoding(); cb.commit(); cb.waitUntilCompleted()
}

var sunDir = [SIMD4<Float>](repeating: SIMD4(0, 1, 0, 1), count: 3), sunE = SIMD4<Float>(0, 0, 0, 0)
for q in (json["suns"] as? [[String: Any]]) ?? [] { let g = (q["g"] as! NSNumber).intValue; sunDir[g] = vec(q["dir"], (q["cos"] as! NSNumber).floatValue); sunE[g] = (q["e"] as! NSNumber).floatValue }
_ = FileManager.default.createFile(atPath: dir + "/out.bin", contents: nil)
let out = FileHandle(forWritingAtPath: dir + "/out.bin")!
let chunk = 200_000, perPass = 4, began = Date()
var at = 0
while at < pointCount {
  let n = min(chunk, pointCount - at)
  let pts = pointData.withUnsafeBytes { device.makeBuffer(bytes: $0.baseAddress! + at * 24, length: n * 24, options: .storageModeShared)! }
  let res = device.makeBuffer(length: n * 48, options: .storageModeShared)!; memset(res.contents(), 0, n * 48)
  var done = 0, pass: UInt32 = 1; let gate = DispatchSemaphore(value: 2); var last: MTLCommandBuffer?
  while done < samples {
    gate.wait()
    let spp = min(perPass, samples - done)
    var p = Params(count: UInt32(n), spp: UInt32(spp), seed: pass &+ UInt32(at), bounces: UInt32(bounces), start: start,
                   sun0: sunDir[0], sun1: sunDir[1], sun2: sunDir[2], sunE: sunE, sky: vec(json["sky"]), cell: vec(json["cell"]))
    let cb = queue.makeCommandBuffer()!, enc = cb.makeComputeCommandEncoder()!
    enc.setComputePipelineState(pipeline); enc.setBuffer(pts, offset: 0, index: 0); enc.setBuffer(res, offset: 0, index: 1); enc.setBytes(&p, length: MemoryLayout<Params>.stride, index: 2)
    enc.setBuffer(quadBuffer, offset: 0, index: 3); enc.setBuffer(tris, offset: 0, index: 4); enc.setAccelerationStructure(accel, bufferIndex: 5); enc.useResource(geometry.vertexBuffer!, usage: .read)
    enc.dispatchThreads(MTLSize(width: n, height: 1, depth: 1), threadsPerThreadgroup: MTLSize(width: min(256, pipeline.maxTotalThreadsPerThreadgroup), height: 1, depth: 1))
    enc.endEncoding(); cb.addCompletedHandler { b in if let e = b.error { print("GPU error", e) }; gate.signal() }; cb.commit(); last = cb
    done += spp; pass += 1
  }
  last?.waitUntilCompleted()
  // Average the samples.
  let f = res.contents().bindMemory(to: Float.self, capacity: n * 12); var o = [Float](repeating: 0, count: n * 12)
  for i in 0..<n { let k = f[i * 12 + 7]; for c in 0..<12 { o[i * 12 + c] = f[i * 12 + c] / k }; o[i * 12 + 3] = 1 - f[i * 12 + 3] / k; o[i * 12 + 7] = 0 }
  out.write(o.withUnsafeBytes { Data($0) })
  at += n
  FileHandle.standardError.write("\r  \(at * 100 / pointCount)%  \(String(format: "%.1f", Date().timeIntervalSince(began)))s".data(using: .utf8)!)
}
print("\n  \(pointCount) points, \(triCount) triangles, \(samples) samples, \(String(format: "%.1f", Date().timeIntervalSince(began)))s")
