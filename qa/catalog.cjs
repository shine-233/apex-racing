var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// catalog.js
var catalog_exports = {};
__export(catalog_exports, {
  cars: () => cars,
  clamp: () => clamp2,
  route: () => route,
  speeds: () => speeds,
  tracks: () => tracks,
  wrap: () => wrap
});
module.exports = __toCommonJS(catalog_exports);

// node_modules/three/build/three.module.js
var REVISION = "170";
var FrontSide = 0;
var BackSide = 1;
var DoubleSide = 2;
var NormalBlending = 1;
var AddEquation = 100;
var SrcAlphaFactor = 204;
var OneMinusSrcAlphaFactor = 205;
var NeverDepth = 0;
var AlwaysDepth = 1;
var LessDepth = 2;
var LessEqualDepth = 3;
var EqualDepth = 4;
var GreaterEqualDepth = 5;
var GreaterDepth = 6;
var NotEqualDepth = 7;
var MultiplyOperation = 0;
var UVMapping = 300;
var RepeatWrapping = 1e3;
var ClampToEdgeWrapping = 1001;
var MirroredRepeatWrapping = 1002;
var NearestFilter = 1003;
var LinearFilter = 1006;
var LinearMipmapLinearFilter = 1008;
var UnsignedByteType = 1009;
var FloatType = 1015;
var RGBAFormat = 1023;
var InterpolateDiscrete = 2300;
var InterpolateLinear = 2301;
var InterpolateSmooth = 2302;
var ZeroCurvatureEnding = 2400;
var ZeroSlopeEnding = 2401;
var WrapAroundEnding = 2402;
var TangentSpaceNormalMap = 0;
var NoColorSpace = "";
var SRGBColorSpace = "srgb";
var LinearSRGBColorSpace = "srgb-linear";
var LinearTransfer = "linear";
var SRGBTransfer = "srgb";
var KeepStencilOp = 7680;
var AlwaysStencilFunc = 519;
var StaticDrawUsage = 35044;
var WebGLCoordinateSystem = 2e3;
var WebGPUCoordinateSystem = 2001;
var EventDispatcher = class {
  addEventListener(type, listener) {
    if (this._listeners === void 0) this._listeners = {};
    const listeners = this._listeners;
    if (listeners[type] === void 0) {
      listeners[type] = [];
    }
    if (listeners[type].indexOf(listener) === -1) {
      listeners[type].push(listener);
    }
  }
  hasEventListener(type, listener) {
    if (this._listeners === void 0) return false;
    const listeners = this._listeners;
    return listeners[type] !== void 0 && listeners[type].indexOf(listener) !== -1;
  }
  removeEventListener(type, listener) {
    if (this._listeners === void 0) return;
    const listeners = this._listeners;
    const listenerArray = listeners[type];
    if (listenerArray !== void 0) {
      const index = listenerArray.indexOf(listener);
      if (index !== -1) {
        listenerArray.splice(index, 1);
      }
    }
  }
  dispatchEvent(event) {
    if (this._listeners === void 0) return;
    const listeners = this._listeners;
    const listenerArray = listeners[event.type];
    if (listenerArray !== void 0) {
      event.target = this;
      const array = listenerArray.slice(0);
      for (let i = 0, l = array.length; i < l; i++) {
        array[i].call(this, event);
      }
      event.target = null;
    }
  }
};
var _lut = ["00", "01", "02", "03", "04", "05", "06", "07", "08", "09", "0a", "0b", "0c", "0d", "0e", "0f", "10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "1a", "1b", "1c", "1d", "1e", "1f", "20", "21", "22", "23", "24", "25", "26", "27", "28", "29", "2a", "2b", "2c", "2d", "2e", "2f", "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "3a", "3b", "3c", "3d", "3e", "3f", "40", "41", "42", "43", "44", "45", "46", "47", "48", "49", "4a", "4b", "4c", "4d", "4e", "4f", "50", "51", "52", "53", "54", "55", "56", "57", "58", "59", "5a", "5b", "5c", "5d", "5e", "5f", "60", "61", "62", "63", "64", "65", "66", "67", "68", "69", "6a", "6b", "6c", "6d", "6e", "6f", "70", "71", "72", "73", "74", "75", "76", "77", "78", "79", "7a", "7b", "7c", "7d", "7e", "7f", "80", "81", "82", "83", "84", "85", "86", "87", "88", "89", "8a", "8b", "8c", "8d", "8e", "8f", "90", "91", "92", "93", "94", "95", "96", "97", "98", "99", "9a", "9b", "9c", "9d", "9e", "9f", "a0", "a1", "a2", "a3", "a4", "a5", "a6", "a7", "a8", "a9", "aa", "ab", "ac", "ad", "ae", "af", "b0", "b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9", "ba", "bb", "bc", "bd", "be", "bf", "c0", "c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "ca", "cb", "cc", "cd", "ce", "cf", "d0", "d1", "d2", "d3", "d4", "d5", "d6", "d7", "d8", "d9", "da", "db", "dc", "dd", "de", "df", "e0", "e1", "e2", "e3", "e4", "e5", "e6", "e7", "e8", "e9", "ea", "eb", "ec", "ed", "ee", "ef", "f0", "f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8", "f9", "fa", "fb", "fc", "fd", "fe", "ff"];
var DEG2RAD = Math.PI / 180;
var RAD2DEG = 180 / Math.PI;
function generateUUID() {
  const d0 = Math.random() * 4294967295 | 0;
  const d1 = Math.random() * 4294967295 | 0;
  const d2 = Math.random() * 4294967295 | 0;
  const d3 = Math.random() * 4294967295 | 0;
  const uuid = _lut[d0 & 255] + _lut[d0 >> 8 & 255] + _lut[d0 >> 16 & 255] + _lut[d0 >> 24 & 255] + "-" + _lut[d1 & 255] + _lut[d1 >> 8 & 255] + "-" + _lut[d1 >> 16 & 15 | 64] + _lut[d1 >> 24 & 255] + "-" + _lut[d2 & 63 | 128] + _lut[d2 >> 8 & 255] + "-" + _lut[d2 >> 16 & 255] + _lut[d2 >> 24 & 255] + _lut[d3 & 255] + _lut[d3 >> 8 & 255] + _lut[d3 >> 16 & 255] + _lut[d3 >> 24 & 255];
  return uuid.toLowerCase();
}
function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}
function euclideanModulo(n, m) {
  return (n % m + m) % m;
}
function lerp(x, y, t) {
  return (1 - t) * x + t * y;
}
function denormalize(value, array) {
  switch (array.constructor) {
    case Float32Array:
      return value;
    case Uint32Array:
      return value / 4294967295;
    case Uint16Array:
      return value / 65535;
    case Uint8Array:
      return value / 255;
    case Int32Array:
      return Math.max(value / 2147483647, -1);
    case Int16Array:
      return Math.max(value / 32767, -1);
    case Int8Array:
      return Math.max(value / 127, -1);
    default:
      throw new Error("Invalid component type.");
  }
}
function normalize(value, array) {
  switch (array.constructor) {
    case Float32Array:
      return value;
    case Uint32Array:
      return Math.round(value * 4294967295);
    case Uint16Array:
      return Math.round(value * 65535);
    case Uint8Array:
      return Math.round(value * 255);
    case Int32Array:
      return Math.round(value * 2147483647);
    case Int16Array:
      return Math.round(value * 32767);
    case Int8Array:
      return Math.round(value * 127);
    default:
      throw new Error("Invalid component type.");
  }
}
var Vector2 = class _Vector2 {
  constructor(x = 0, y = 0) {
    _Vector2.prototype.isVector2 = true;
    this.x = x;
    this.y = y;
  }
  get width() {
    return this.x;
  }
  set width(value) {
    this.x = value;
  }
  get height() {
    return this.y;
  }
  set height(value) {
    this.y = value;
  }
  set(x, y) {
    this.x = x;
    this.y = y;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y);
  }
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    return this;
  }
  add(v) {
    this.x += v.x;
    this.y += v.y;
    return this;
  }
  addScalar(s) {
    this.x += s;
    this.y += s;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    return this;
  }
  addScaledVector(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    return this;
  }
  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    return this;
  }
  subScalar(s) {
    this.x -= s;
    this.y -= s;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    return this;
  }
  multiply(v) {
    this.x *= v.x;
    this.y *= v.y;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    return this;
  }
  divide(v) {
    this.x /= v.x;
    this.y /= v.y;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  applyMatrix3(m) {
    const x = this.x, y = this.y;
    const e = m.elements;
    this.x = e[0] * x + e[3] * y + e[6];
    this.y = e[1] * x + e[4] * y + e[7];
    return this;
  }
  min(v) {
    this.x = Math.min(this.x, v.x);
    this.y = Math.min(this.y, v.y);
    return this;
  }
  max(v) {
    this.x = Math.max(this.x, v.x);
    this.y = Math.max(this.y, v.y);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    return this;
  }
  dot(v) {
    return this.x * v.x + this.y * v.y;
  }
  cross(v) {
    return this.x * v.y - this.y * v.x;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  angle() {
    const angle = Math.atan2(-this.y, -this.x) + Math.PI;
    return angle;
  }
  angleTo(v) {
    const denominator = Math.sqrt(this.lengthSq() * v.lengthSq());
    if (denominator === 0) return Math.PI / 2;
    const theta = this.dot(v) / denominator;
    return Math.acos(clamp(theta, -1, 1));
  }
  distanceTo(v) {
    return Math.sqrt(this.distanceToSquared(v));
  }
  distanceToSquared(v) {
    const dx = this.x - v.x, dy = this.y - v.y;
    return dx * dx + dy * dy;
  }
  manhattanDistanceTo(v) {
    return Math.abs(this.x - v.x) + Math.abs(this.y - v.y);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v, alpha) {
    this.x += (v.x - this.x) * alpha;
    this.y += (v.y - this.y) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    return this;
  }
  equals(v) {
    return v.x === this.x && v.y === this.y;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    return array;
  }
  fromBufferAttribute(attribute, index) {
    this.x = attribute.getX(index);
    this.y = attribute.getY(index);
    return this;
  }
  rotateAround(center, angle) {
    const c = Math.cos(angle), s = Math.sin(angle);
    const x = this.x - center.x;
    const y = this.y - center.y;
    this.x = x * c - y * s + center.x;
    this.y = x * s + y * c + center.y;
    return this;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
  }
};
var Matrix3 = class _Matrix3 {
  constructor(n11, n12, n13, n21, n22, n23, n31, n32, n33) {
    _Matrix3.prototype.isMatrix3 = true;
    this.elements = [
      1,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      1
    ];
    if (n11 !== void 0) {
      this.set(n11, n12, n13, n21, n22, n23, n31, n32, n33);
    }
  }
  set(n11, n12, n13, n21, n22, n23, n31, n32, n33) {
    const te = this.elements;
    te[0] = n11;
    te[1] = n21;
    te[2] = n31;
    te[3] = n12;
    te[4] = n22;
    te[5] = n32;
    te[6] = n13;
    te[7] = n23;
    te[8] = n33;
    return this;
  }
  identity() {
    this.set(
      1,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      1
    );
    return this;
  }
  copy(m) {
    const te = this.elements;
    const me = m.elements;
    te[0] = me[0];
    te[1] = me[1];
    te[2] = me[2];
    te[3] = me[3];
    te[4] = me[4];
    te[5] = me[5];
    te[6] = me[6];
    te[7] = me[7];
    te[8] = me[8];
    return this;
  }
  extractBasis(xAxis, yAxis, zAxis) {
    xAxis.setFromMatrix3Column(this, 0);
    yAxis.setFromMatrix3Column(this, 1);
    zAxis.setFromMatrix3Column(this, 2);
    return this;
  }
  setFromMatrix4(m) {
    const me = m.elements;
    this.set(
      me[0],
      me[4],
      me[8],
      me[1],
      me[5],
      me[9],
      me[2],
      me[6],
      me[10]
    );
    return this;
  }
  multiply(m) {
    return this.multiplyMatrices(this, m);
  }
  premultiply(m) {
    return this.multiplyMatrices(m, this);
  }
  multiplyMatrices(a, b) {
    const ae = a.elements;
    const be = b.elements;
    const te = this.elements;
    const a11 = ae[0], a12 = ae[3], a13 = ae[6];
    const a21 = ae[1], a22 = ae[4], a23 = ae[7];
    const a31 = ae[2], a32 = ae[5], a33 = ae[8];
    const b11 = be[0], b12 = be[3], b13 = be[6];
    const b21 = be[1], b22 = be[4], b23 = be[7];
    const b31 = be[2], b32 = be[5], b33 = be[8];
    te[0] = a11 * b11 + a12 * b21 + a13 * b31;
    te[3] = a11 * b12 + a12 * b22 + a13 * b32;
    te[6] = a11 * b13 + a12 * b23 + a13 * b33;
    te[1] = a21 * b11 + a22 * b21 + a23 * b31;
    te[4] = a21 * b12 + a22 * b22 + a23 * b32;
    te[7] = a21 * b13 + a22 * b23 + a23 * b33;
    te[2] = a31 * b11 + a32 * b21 + a33 * b31;
    te[5] = a31 * b12 + a32 * b22 + a33 * b32;
    te[8] = a31 * b13 + a32 * b23 + a33 * b33;
    return this;
  }
  multiplyScalar(s) {
    const te = this.elements;
    te[0] *= s;
    te[3] *= s;
    te[6] *= s;
    te[1] *= s;
    te[4] *= s;
    te[7] *= s;
    te[2] *= s;
    te[5] *= s;
    te[8] *= s;
    return this;
  }
  determinant() {
    const te = this.elements;
    const a = te[0], b = te[1], c = te[2], d = te[3], e = te[4], f = te[5], g = te[6], h = te[7], i = te[8];
    return a * e * i - a * f * h - b * d * i + b * f * g + c * d * h - c * e * g;
  }
  invert() {
    const te = this.elements, n11 = te[0], n21 = te[1], n31 = te[2], n12 = te[3], n22 = te[4], n32 = te[5], n13 = te[6], n23 = te[7], n33 = te[8], t11 = n33 * n22 - n32 * n23, t12 = n32 * n13 - n33 * n12, t13 = n23 * n12 - n22 * n13, det = n11 * t11 + n21 * t12 + n31 * t13;
    if (det === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0);
    const detInv = 1 / det;
    te[0] = t11 * detInv;
    te[1] = (n31 * n23 - n33 * n21) * detInv;
    te[2] = (n32 * n21 - n31 * n22) * detInv;
    te[3] = t12 * detInv;
    te[4] = (n33 * n11 - n31 * n13) * detInv;
    te[5] = (n31 * n12 - n32 * n11) * detInv;
    te[6] = t13 * detInv;
    te[7] = (n21 * n13 - n23 * n11) * detInv;
    te[8] = (n22 * n11 - n21 * n12) * detInv;
    return this;
  }
  transpose() {
    let tmp2;
    const m = this.elements;
    tmp2 = m[1];
    m[1] = m[3];
    m[3] = tmp2;
    tmp2 = m[2];
    m[2] = m[6];
    m[6] = tmp2;
    tmp2 = m[5];
    m[5] = m[7];
    m[7] = tmp2;
    return this;
  }
  getNormalMatrix(matrix4) {
    return this.setFromMatrix4(matrix4).invert().transpose();
  }
  transposeIntoArray(r) {
    const m = this.elements;
    r[0] = m[0];
    r[1] = m[3];
    r[2] = m[6];
    r[3] = m[1];
    r[4] = m[4];
    r[5] = m[7];
    r[6] = m[2];
    r[7] = m[5];
    r[8] = m[8];
    return this;
  }
  setUvTransform(tx, ty, sx, sy, rotation, cx, cy) {
    const c = Math.cos(rotation);
    const s = Math.sin(rotation);
    this.set(
      sx * c,
      sx * s,
      -sx * (c * cx + s * cy) + cx + tx,
      -sy * s,
      sy * c,
      -sy * (-s * cx + c * cy) + cy + ty,
      0,
      0,
      1
    );
    return this;
  }
  //
  scale(sx, sy) {
    this.premultiply(_m3.makeScale(sx, sy));
    return this;
  }
  rotate(theta) {
    this.premultiply(_m3.makeRotation(-theta));
    return this;
  }
  translate(tx, ty) {
    this.premultiply(_m3.makeTranslation(tx, ty));
    return this;
  }
  // for 2D Transforms
  makeTranslation(x, y) {
    if (x.isVector2) {
      this.set(
        1,
        0,
        x.x,
        0,
        1,
        x.y,
        0,
        0,
        1
      );
    } else {
      this.set(
        1,
        0,
        x,
        0,
        1,
        y,
        0,
        0,
        1
      );
    }
    return this;
  }
  makeRotation(theta) {
    const c = Math.cos(theta);
    const s = Math.sin(theta);
    this.set(
      c,
      -s,
      0,
      s,
      c,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeScale(x, y) {
    this.set(
      x,
      0,
      0,
      0,
      y,
      0,
      0,
      0,
      1
    );
    return this;
  }
  //
  equals(matrix) {
    const te = this.elements;
    const me = matrix.elements;
    for (let i = 0; i < 9; i++) {
      if (te[i] !== me[i]) return false;
    }
    return true;
  }
  fromArray(array, offset = 0) {
    for (let i = 0; i < 9; i++) {
      this.elements[i] = array[i + offset];
    }
    return this;
  }
  toArray(array = [], offset = 0) {
    const te = this.elements;
    array[offset] = te[0];
    array[offset + 1] = te[1];
    array[offset + 2] = te[2];
    array[offset + 3] = te[3];
    array[offset + 4] = te[4];
    array[offset + 5] = te[5];
    array[offset + 6] = te[6];
    array[offset + 7] = te[7];
    array[offset + 8] = te[8];
    return array;
  }
  clone() {
    return new this.constructor().fromArray(this.elements);
  }
};
var _m3 = /* @__PURE__ */ new Matrix3();
function arrayNeedsUint32(array) {
  for (let i = array.length - 1; i >= 0; --i) {
    if (array[i] >= 65535) return true;
  }
  return false;
}
function createElementNS(name) {
  return document.createElementNS("http://www.w3.org/1999/xhtml", name);
}
var ColorManagement = {
  enabled: true,
  workingColorSpace: LinearSRGBColorSpace,
  /**
   * Implementations of supported color spaces.
   *
   * Required:
   *	- primaries: chromaticity coordinates [ rx ry gx gy bx by ]
   *	- whitePoint: reference white [ x y ]
   *	- transfer: transfer function (pre-defined)
   *	- toXYZ: Matrix3 RGB to XYZ transform
   *	- fromXYZ: Matrix3 XYZ to RGB transform
   *	- luminanceCoefficients: RGB luminance coefficients
   *
   * Optional:
   *  - outputColorSpaceConfig: { drawingBufferColorSpace: ColorSpace }
   *  - workingColorSpaceConfig: { unpackColorSpace: ColorSpace }
   *
   * Reference:
   * - https://www.russellcottrell.com/photo/matrixCalculator.htm
   */
  spaces: {},
  convert: function(color, sourceColorSpace, targetColorSpace) {
    if (this.enabled === false || sourceColorSpace === targetColorSpace || !sourceColorSpace || !targetColorSpace) {
      return color;
    }
    if (this.spaces[sourceColorSpace].transfer === SRGBTransfer) {
      color.r = SRGBToLinear(color.r);
      color.g = SRGBToLinear(color.g);
      color.b = SRGBToLinear(color.b);
    }
    if (this.spaces[sourceColorSpace].primaries !== this.spaces[targetColorSpace].primaries) {
      color.applyMatrix3(this.spaces[sourceColorSpace].toXYZ);
      color.applyMatrix3(this.spaces[targetColorSpace].fromXYZ);
    }
    if (this.spaces[targetColorSpace].transfer === SRGBTransfer) {
      color.r = LinearToSRGB(color.r);
      color.g = LinearToSRGB(color.g);
      color.b = LinearToSRGB(color.b);
    }
    return color;
  },
  fromWorkingColorSpace: function(color, targetColorSpace) {
    return this.convert(color, this.workingColorSpace, targetColorSpace);
  },
  toWorkingColorSpace: function(color, sourceColorSpace) {
    return this.convert(color, sourceColorSpace, this.workingColorSpace);
  },
  getPrimaries: function(colorSpace) {
    return this.spaces[colorSpace].primaries;
  },
  getTransfer: function(colorSpace) {
    if (colorSpace === NoColorSpace) return LinearTransfer;
    return this.spaces[colorSpace].transfer;
  },
  getLuminanceCoefficients: function(target, colorSpace = this.workingColorSpace) {
    return target.fromArray(this.spaces[colorSpace].luminanceCoefficients);
  },
  define: function(colorSpaces) {
    Object.assign(this.spaces, colorSpaces);
  },
  // Internal APIs
  _getMatrix: function(targetMatrix, sourceColorSpace, targetColorSpace) {
    return targetMatrix.copy(this.spaces[sourceColorSpace].toXYZ).multiply(this.spaces[targetColorSpace].fromXYZ);
  },
  _getDrawingBufferColorSpace: function(colorSpace) {
    return this.spaces[colorSpace].outputColorSpaceConfig.drawingBufferColorSpace;
  },
  _getUnpackColorSpace: function(colorSpace = this.workingColorSpace) {
    return this.spaces[colorSpace].workingColorSpaceConfig.unpackColorSpace;
  }
};
function SRGBToLinear(c) {
  return c < 0.04045 ? c * 0.0773993808 : Math.pow(c * 0.9478672986 + 0.0521327014, 2.4);
}
function LinearToSRGB(c) {
  return c < 31308e-7 ? c * 12.92 : 1.055 * Math.pow(c, 0.41666) - 0.055;
}
var REC709_PRIMARIES = [0.64, 0.33, 0.3, 0.6, 0.15, 0.06];
var REC709_LUMINANCE_COEFFICIENTS = [0.2126, 0.7152, 0.0722];
var D65 = [0.3127, 0.329];
var LINEAR_REC709_TO_XYZ = /* @__PURE__ */ new Matrix3().set(
  0.4123908,
  0.3575843,
  0.1804808,
  0.212639,
  0.7151687,
  0.0721923,
  0.0193308,
  0.1191948,
  0.9505322
);
var XYZ_TO_LINEAR_REC709 = /* @__PURE__ */ new Matrix3().set(
  3.2409699,
  -1.5373832,
  -0.4986108,
  -0.9692436,
  1.8759675,
  0.0415551,
  0.0556301,
  -0.203977,
  1.0569715
);
ColorManagement.define({
  [LinearSRGBColorSpace]: {
    primaries: REC709_PRIMARIES,
    whitePoint: D65,
    transfer: LinearTransfer,
    toXYZ: LINEAR_REC709_TO_XYZ,
    fromXYZ: XYZ_TO_LINEAR_REC709,
    luminanceCoefficients: REC709_LUMINANCE_COEFFICIENTS,
    workingColorSpaceConfig: { unpackColorSpace: SRGBColorSpace },
    outputColorSpaceConfig: { drawingBufferColorSpace: SRGBColorSpace }
  },
  [SRGBColorSpace]: {
    primaries: REC709_PRIMARIES,
    whitePoint: D65,
    transfer: SRGBTransfer,
    toXYZ: LINEAR_REC709_TO_XYZ,
    fromXYZ: XYZ_TO_LINEAR_REC709,
    luminanceCoefficients: REC709_LUMINANCE_COEFFICIENTS,
    outputColorSpaceConfig: { drawingBufferColorSpace: SRGBColorSpace }
  }
});
var _canvas;
var ImageUtils = class {
  static getDataURL(image) {
    if (/^data:/i.test(image.src)) {
      return image.src;
    }
    if (typeof HTMLCanvasElement === "undefined") {
      return image.src;
    }
    let canvas;
    if (image instanceof HTMLCanvasElement) {
      canvas = image;
    } else {
      if (_canvas === void 0) _canvas = createElementNS("canvas");
      _canvas.width = image.width;
      _canvas.height = image.height;
      const context = _canvas.getContext("2d");
      if (image instanceof ImageData) {
        context.putImageData(image, 0, 0);
      } else {
        context.drawImage(image, 0, 0, image.width, image.height);
      }
      canvas = _canvas;
    }
    if (canvas.width > 2048 || canvas.height > 2048) {
      console.warn("THREE.ImageUtils.getDataURL: Image converted to jpg for performance reasons", image);
      return canvas.toDataURL("image/jpeg", 0.6);
    } else {
      return canvas.toDataURL("image/png");
    }
  }
  static sRGBToLinear(image) {
    if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement || typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement || typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
      const canvas = createElementNS("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const context = canvas.getContext("2d");
      context.drawImage(image, 0, 0, image.width, image.height);
      const imageData = context.getImageData(0, 0, image.width, image.height);
      const data2 = imageData.data;
      for (let i = 0; i < data2.length; i++) {
        data2[i] = SRGBToLinear(data2[i] / 255) * 255;
      }
      context.putImageData(imageData, 0, 0);
      return canvas;
    } else if (image.data) {
      const data2 = image.data.slice(0);
      for (let i = 0; i < data2.length; i++) {
        if (data2 instanceof Uint8Array || data2 instanceof Uint8ClampedArray) {
          data2[i] = Math.floor(SRGBToLinear(data2[i] / 255) * 255);
        } else {
          data2[i] = SRGBToLinear(data2[i]);
        }
      }
      return {
        data: data2,
        width: image.width,
        height: image.height
      };
    } else {
      console.warn("THREE.ImageUtils.sRGBToLinear(): Unsupported image type. No color space conversion applied.");
      return image;
    }
  }
};
var _sourceId = 0;
var Source = class {
  constructor(data2 = null) {
    this.isSource = true;
    Object.defineProperty(this, "id", { value: _sourceId++ });
    this.uuid = generateUUID();
    this.data = data2;
    this.dataReady = true;
    this.version = 0;
  }
  set needsUpdate(value) {
    if (value === true) this.version++;
  }
  toJSON(meta) {
    const isRootObject = meta === void 0 || typeof meta === "string";
    if (!isRootObject && meta.images[this.uuid] !== void 0) {
      return meta.images[this.uuid];
    }
    const output = {
      uuid: this.uuid,
      url: ""
    };
    const data2 = this.data;
    if (data2 !== null) {
      let url;
      if (Array.isArray(data2)) {
        url = [];
        for (let i = 0, l = data2.length; i < l; i++) {
          if (data2[i].isDataTexture) {
            url.push(serializeImage(data2[i].image));
          } else {
            url.push(serializeImage(data2[i]));
          }
        }
      } else {
        url = serializeImage(data2);
      }
      output.url = url;
    }
    if (!isRootObject) {
      meta.images[this.uuid] = output;
    }
    return output;
  }
};
function serializeImage(image) {
  if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement || typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement || typeof ImageBitmap !== "undefined" && image instanceof ImageBitmap) {
    return ImageUtils.getDataURL(image);
  } else {
    if (image.data) {
      return {
        data: Array.from(image.data),
        width: image.width,
        height: image.height,
        type: image.data.constructor.name
      };
    } else {
      console.warn("THREE.Texture: Unable to serialize Texture.");
      return {};
    }
  }
}
var _textureId = 0;
var Texture = class _Texture extends EventDispatcher {
  constructor(image = _Texture.DEFAULT_IMAGE, mapping = _Texture.DEFAULT_MAPPING, wrapS = ClampToEdgeWrapping, wrapT = ClampToEdgeWrapping, magFilter = LinearFilter, minFilter = LinearMipmapLinearFilter, format = RGBAFormat, type = UnsignedByteType, anisotropy = _Texture.DEFAULT_ANISOTROPY, colorSpace = NoColorSpace) {
    super();
    this.isTexture = true;
    Object.defineProperty(this, "id", { value: _textureId++ });
    this.uuid = generateUUID();
    this.name = "";
    this.source = new Source(image);
    this.mipmaps = [];
    this.mapping = mapping;
    this.channel = 0;
    this.wrapS = wrapS;
    this.wrapT = wrapT;
    this.magFilter = magFilter;
    this.minFilter = minFilter;
    this.anisotropy = anisotropy;
    this.format = format;
    this.internalFormat = null;
    this.type = type;
    this.offset = new Vector2(0, 0);
    this.repeat = new Vector2(1, 1);
    this.center = new Vector2(0, 0);
    this.rotation = 0;
    this.matrixAutoUpdate = true;
    this.matrix = new Matrix3();
    this.generateMipmaps = true;
    this.premultiplyAlpha = false;
    this.flipY = true;
    this.unpackAlignment = 4;
    this.colorSpace = colorSpace;
    this.userData = {};
    this.version = 0;
    this.onUpdate = null;
    this.isRenderTargetTexture = false;
    this.pmremVersion = 0;
  }
  get image() {
    return this.source.data;
  }
  set image(value = null) {
    this.source.data = value;
  }
  updateMatrix() {
    this.matrix.setUvTransform(this.offset.x, this.offset.y, this.repeat.x, this.repeat.y, this.rotation, this.center.x, this.center.y);
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(source) {
    this.name = source.name;
    this.source = source.source;
    this.mipmaps = source.mipmaps.slice(0);
    this.mapping = source.mapping;
    this.channel = source.channel;
    this.wrapS = source.wrapS;
    this.wrapT = source.wrapT;
    this.magFilter = source.magFilter;
    this.minFilter = source.minFilter;
    this.anisotropy = source.anisotropy;
    this.format = source.format;
    this.internalFormat = source.internalFormat;
    this.type = source.type;
    this.offset.copy(source.offset);
    this.repeat.copy(source.repeat);
    this.center.copy(source.center);
    this.rotation = source.rotation;
    this.matrixAutoUpdate = source.matrixAutoUpdate;
    this.matrix.copy(source.matrix);
    this.generateMipmaps = source.generateMipmaps;
    this.premultiplyAlpha = source.premultiplyAlpha;
    this.flipY = source.flipY;
    this.unpackAlignment = source.unpackAlignment;
    this.colorSpace = source.colorSpace;
    this.userData = JSON.parse(JSON.stringify(source.userData));
    this.needsUpdate = true;
    return this;
  }
  toJSON(meta) {
    const isRootObject = meta === void 0 || typeof meta === "string";
    if (!isRootObject && meta.textures[this.uuid] !== void 0) {
      return meta.textures[this.uuid];
    }
    const output = {
      metadata: {
        version: 4.6,
        type: "Texture",
        generator: "Texture.toJSON"
      },
      uuid: this.uuid,
      name: this.name,
      image: this.source.toJSON(meta).uuid,
      mapping: this.mapping,
      channel: this.channel,
      repeat: [this.repeat.x, this.repeat.y],
      offset: [this.offset.x, this.offset.y],
      center: [this.center.x, this.center.y],
      rotation: this.rotation,
      wrap: [this.wrapS, this.wrapT],
      format: this.format,
      internalFormat: this.internalFormat,
      type: this.type,
      colorSpace: this.colorSpace,
      minFilter: this.minFilter,
      magFilter: this.magFilter,
      anisotropy: this.anisotropy,
      flipY: this.flipY,
      generateMipmaps: this.generateMipmaps,
      premultiplyAlpha: this.premultiplyAlpha,
      unpackAlignment: this.unpackAlignment
    };
    if (Object.keys(this.userData).length > 0) output.userData = this.userData;
    if (!isRootObject) {
      meta.textures[this.uuid] = output;
    }
    return output;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
  transformUv(uv) {
    if (this.mapping !== UVMapping) return uv;
    uv.applyMatrix3(this.matrix);
    if (uv.x < 0 || uv.x > 1) {
      switch (this.wrapS) {
        case RepeatWrapping:
          uv.x = uv.x - Math.floor(uv.x);
          break;
        case ClampToEdgeWrapping:
          uv.x = uv.x < 0 ? 0 : 1;
          break;
        case MirroredRepeatWrapping:
          if (Math.abs(Math.floor(uv.x) % 2) === 1) {
            uv.x = Math.ceil(uv.x) - uv.x;
          } else {
            uv.x = uv.x - Math.floor(uv.x);
          }
          break;
      }
    }
    if (uv.y < 0 || uv.y > 1) {
      switch (this.wrapT) {
        case RepeatWrapping:
          uv.y = uv.y - Math.floor(uv.y);
          break;
        case ClampToEdgeWrapping:
          uv.y = uv.y < 0 ? 0 : 1;
          break;
        case MirroredRepeatWrapping:
          if (Math.abs(Math.floor(uv.y) % 2) === 1) {
            uv.y = Math.ceil(uv.y) - uv.y;
          } else {
            uv.y = uv.y - Math.floor(uv.y);
          }
          break;
      }
    }
    if (this.flipY) {
      uv.y = 1 - uv.y;
    }
    return uv;
  }
  set needsUpdate(value) {
    if (value === true) {
      this.version++;
      this.source.needsUpdate = true;
    }
  }
  set needsPMREMUpdate(value) {
    if (value === true) {
      this.pmremVersion++;
    }
  }
};
Texture.DEFAULT_IMAGE = null;
Texture.DEFAULT_MAPPING = UVMapping;
Texture.DEFAULT_ANISOTROPY = 1;
var Vector4 = class _Vector4 {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    _Vector4.prototype.isVector4 = true;
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
  }
  get width() {
    return this.z;
  }
  set width(value) {
    this.z = value;
  }
  get height() {
    return this.w;
  }
  set height(value) {
    this.w = value;
  }
  set(x, y, z, w) {
    this.x = x;
    this.y = y;
    this.z = z;
    this.w = w;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    this.z = scalar;
    this.w = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setZ(z) {
    this.z = z;
    return this;
  }
  setW(w) {
    this.w = w;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      case 2:
        this.z = value;
        break;
      case 3:
        this.w = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      case 3:
        return this.w;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y, this.z, this.w);
  }
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    this.w = v.w !== void 0 ? v.w : 1;
    return this;
  }
  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    this.w += v.w;
    return this;
  }
  addScalar(s) {
    this.x += s;
    this.y += s;
    this.z += s;
    this.w += s;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    this.z = a.z + b.z;
    this.w = a.w + b.w;
    return this;
  }
  addScaledVector(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    this.z += v.z * s;
    this.w += v.w * s;
    return this;
  }
  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    this.w -= v.w;
    return this;
  }
  subScalar(s) {
    this.x -= s;
    this.y -= s;
    this.z -= s;
    this.w -= s;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    this.z = a.z - b.z;
    this.w = a.w - b.w;
    return this;
  }
  multiply(v) {
    this.x *= v.x;
    this.y *= v.y;
    this.z *= v.z;
    this.w *= v.w;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    this.w *= scalar;
    return this;
  }
  applyMatrix4(m) {
    const x = this.x, y = this.y, z = this.z, w = this.w;
    const e = m.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z + e[12] * w;
    this.y = e[1] * x + e[5] * y + e[9] * z + e[13] * w;
    this.z = e[2] * x + e[6] * y + e[10] * z + e[14] * w;
    this.w = e[3] * x + e[7] * y + e[11] * z + e[15] * w;
    return this;
  }
  divide(v) {
    this.x /= v.x;
    this.y /= v.y;
    this.z /= v.z;
    this.w /= v.w;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  setAxisAngleFromQuaternion(q) {
    this.w = 2 * Math.acos(q.w);
    const s = Math.sqrt(1 - q.w * q.w);
    if (s < 1e-4) {
      this.x = 1;
      this.y = 0;
      this.z = 0;
    } else {
      this.x = q.x / s;
      this.y = q.y / s;
      this.z = q.z / s;
    }
    return this;
  }
  setAxisAngleFromRotationMatrix(m) {
    let angle, x, y, z;
    const epsilon = 0.01, epsilon2 = 0.1, te = m.elements, m11 = te[0], m12 = te[4], m13 = te[8], m21 = te[1], m22 = te[5], m23 = te[9], m31 = te[2], m32 = te[6], m33 = te[10];
    if (Math.abs(m12 - m21) < epsilon && Math.abs(m13 - m31) < epsilon && Math.abs(m23 - m32) < epsilon) {
      if (Math.abs(m12 + m21) < epsilon2 && Math.abs(m13 + m31) < epsilon2 && Math.abs(m23 + m32) < epsilon2 && Math.abs(m11 + m22 + m33 - 3) < epsilon2) {
        this.set(1, 0, 0, 0);
        return this;
      }
      angle = Math.PI;
      const xx = (m11 + 1) / 2;
      const yy = (m22 + 1) / 2;
      const zz = (m33 + 1) / 2;
      const xy = (m12 + m21) / 4;
      const xz = (m13 + m31) / 4;
      const yz = (m23 + m32) / 4;
      if (xx > yy && xx > zz) {
        if (xx < epsilon) {
          x = 0;
          y = 0.707106781;
          z = 0.707106781;
        } else {
          x = Math.sqrt(xx);
          y = xy / x;
          z = xz / x;
        }
      } else if (yy > zz) {
        if (yy < epsilon) {
          x = 0.707106781;
          y = 0;
          z = 0.707106781;
        } else {
          y = Math.sqrt(yy);
          x = xy / y;
          z = yz / y;
        }
      } else {
        if (zz < epsilon) {
          x = 0.707106781;
          y = 0.707106781;
          z = 0;
        } else {
          z = Math.sqrt(zz);
          x = xz / z;
          y = yz / z;
        }
      }
      this.set(x, y, z, angle);
      return this;
    }
    let s = Math.sqrt((m32 - m23) * (m32 - m23) + (m13 - m31) * (m13 - m31) + (m21 - m12) * (m21 - m12));
    if (Math.abs(s) < 1e-3) s = 1;
    this.x = (m32 - m23) / s;
    this.y = (m13 - m31) / s;
    this.z = (m21 - m12) / s;
    this.w = Math.acos((m11 + m22 + m33 - 1) / 2);
    return this;
  }
  setFromMatrixPosition(m) {
    const e = m.elements;
    this.x = e[12];
    this.y = e[13];
    this.z = e[14];
    this.w = e[15];
    return this;
  }
  min(v) {
    this.x = Math.min(this.x, v.x);
    this.y = Math.min(this.y, v.y);
    this.z = Math.min(this.z, v.z);
    this.w = Math.min(this.w, v.w);
    return this;
  }
  max(v) {
    this.x = Math.max(this.x, v.x);
    this.y = Math.max(this.y, v.y);
    this.z = Math.max(this.z, v.z);
    this.w = Math.max(this.w, v.w);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    this.z = Math.max(min.z, Math.min(max.z, this.z));
    this.w = Math.max(min.w, Math.min(max.w, this.w));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    this.z = Math.max(minVal, Math.min(maxVal, this.z));
    this.w = Math.max(minVal, Math.min(maxVal, this.w));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    this.z = Math.floor(this.z);
    this.w = Math.floor(this.w);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    this.z = Math.ceil(this.z);
    this.w = Math.ceil(this.w);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    this.z = Math.round(this.z);
    this.w = Math.round(this.w);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    this.z = Math.trunc(this.z);
    this.w = Math.trunc(this.w);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    this.w = -this.w;
    return this;
  }
  dot(v) {
    return this.x * v.x + this.y * v.y + this.z * v.z + this.w * v.w;
  }
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z + this.w * this.w);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z) + Math.abs(this.w);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v, alpha) {
    this.x += (v.x - this.x) * alpha;
    this.y += (v.y - this.y) * alpha;
    this.z += (v.z - this.z) * alpha;
    this.w += (v.w - this.w) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    this.z = v1.z + (v2.z - v1.z) * alpha;
    this.w = v1.w + (v2.w - v1.w) * alpha;
    return this;
  }
  equals(v) {
    return v.x === this.x && v.y === this.y && v.z === this.z && v.w === this.w;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    this.z = array[offset + 2];
    this.w = array[offset + 3];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    array[offset + 2] = this.z;
    array[offset + 3] = this.w;
    return array;
  }
  fromBufferAttribute(attribute, index) {
    this.x = attribute.getX(index);
    this.y = attribute.getY(index);
    this.z = attribute.getZ(index);
    this.w = attribute.getW(index);
    return this;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    this.z = Math.random();
    this.w = Math.random();
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
    yield this.z;
    yield this.w;
  }
};
var Quaternion = class {
  constructor(x = 0, y = 0, z = 0, w = 1) {
    this.isQuaternion = true;
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w;
  }
  static slerpFlat(dst, dstOffset, src0, srcOffset0, src1, srcOffset1, t) {
    let x0 = src0[srcOffset0 + 0], y0 = src0[srcOffset0 + 1], z0 = src0[srcOffset0 + 2], w0 = src0[srcOffset0 + 3];
    const x1 = src1[srcOffset1 + 0], y1 = src1[srcOffset1 + 1], z1 = src1[srcOffset1 + 2], w1 = src1[srcOffset1 + 3];
    if (t === 0) {
      dst[dstOffset + 0] = x0;
      dst[dstOffset + 1] = y0;
      dst[dstOffset + 2] = z0;
      dst[dstOffset + 3] = w0;
      return;
    }
    if (t === 1) {
      dst[dstOffset + 0] = x1;
      dst[dstOffset + 1] = y1;
      dst[dstOffset + 2] = z1;
      dst[dstOffset + 3] = w1;
      return;
    }
    if (w0 !== w1 || x0 !== x1 || y0 !== y1 || z0 !== z1) {
      let s = 1 - t;
      const cos = x0 * x1 + y0 * y1 + z0 * z1 + w0 * w1, dir = cos >= 0 ? 1 : -1, sqrSin = 1 - cos * cos;
      if (sqrSin > Number.EPSILON) {
        const sin = Math.sqrt(sqrSin), len = Math.atan2(sin, cos * dir);
        s = Math.sin(s * len) / sin;
        t = Math.sin(t * len) / sin;
      }
      const tDir = t * dir;
      x0 = x0 * s + x1 * tDir;
      y0 = y0 * s + y1 * tDir;
      z0 = z0 * s + z1 * tDir;
      w0 = w0 * s + w1 * tDir;
      if (s === 1 - t) {
        const f = 1 / Math.sqrt(x0 * x0 + y0 * y0 + z0 * z0 + w0 * w0);
        x0 *= f;
        y0 *= f;
        z0 *= f;
        w0 *= f;
      }
    }
    dst[dstOffset] = x0;
    dst[dstOffset + 1] = y0;
    dst[dstOffset + 2] = z0;
    dst[dstOffset + 3] = w0;
  }
  static multiplyQuaternionsFlat(dst, dstOffset, src0, srcOffset0, src1, srcOffset1) {
    const x0 = src0[srcOffset0];
    const y0 = src0[srcOffset0 + 1];
    const z0 = src0[srcOffset0 + 2];
    const w0 = src0[srcOffset0 + 3];
    const x1 = src1[srcOffset1];
    const y1 = src1[srcOffset1 + 1];
    const z1 = src1[srcOffset1 + 2];
    const w1 = src1[srcOffset1 + 3];
    dst[dstOffset] = x0 * w1 + w0 * x1 + y0 * z1 - z0 * y1;
    dst[dstOffset + 1] = y0 * w1 + w0 * y1 + z0 * x1 - x0 * z1;
    dst[dstOffset + 2] = z0 * w1 + w0 * z1 + x0 * y1 - y0 * x1;
    dst[dstOffset + 3] = w0 * w1 - x0 * x1 - y0 * y1 - z0 * z1;
    return dst;
  }
  get x() {
    return this._x;
  }
  set x(value) {
    this._x = value;
    this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(value) {
    this._y = value;
    this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(value) {
    this._z = value;
    this._onChangeCallback();
  }
  get w() {
    return this._w;
  }
  set w(value) {
    this._w = value;
    this._onChangeCallback();
  }
  set(x, y, z, w) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._w = w;
    this._onChangeCallback();
    return this;
  }
  clone() {
    return new this.constructor(this._x, this._y, this._z, this._w);
  }
  copy(quaternion) {
    this._x = quaternion.x;
    this._y = quaternion.y;
    this._z = quaternion.z;
    this._w = quaternion.w;
    this._onChangeCallback();
    return this;
  }
  setFromEuler(euler, update = true) {
    const x = euler._x, y = euler._y, z = euler._z, order = euler._order;
    const cos = Math.cos;
    const sin = Math.sin;
    const c1 = cos(x / 2);
    const c2 = cos(y / 2);
    const c3 = cos(z / 2);
    const s1 = sin(x / 2);
    const s2 = sin(y / 2);
    const s3 = sin(z / 2);
    switch (order) {
      case "XYZ":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "YXZ":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case "ZXY":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "ZYX":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      case "YZX":
        this._x = s1 * c2 * c3 + c1 * s2 * s3;
        this._y = c1 * s2 * c3 + s1 * c2 * s3;
        this._z = c1 * c2 * s3 - s1 * s2 * c3;
        this._w = c1 * c2 * c3 - s1 * s2 * s3;
        break;
      case "XZY":
        this._x = s1 * c2 * c3 - c1 * s2 * s3;
        this._y = c1 * s2 * c3 - s1 * c2 * s3;
        this._z = c1 * c2 * s3 + s1 * s2 * c3;
        this._w = c1 * c2 * c3 + s1 * s2 * s3;
        break;
      default:
        console.warn("THREE.Quaternion: .setFromEuler() encountered an unknown order: " + order);
    }
    if (update === true) this._onChangeCallback();
    return this;
  }
  setFromAxisAngle(axis, angle) {
    const halfAngle = angle / 2, s = Math.sin(halfAngle);
    this._x = axis.x * s;
    this._y = axis.y * s;
    this._z = axis.z * s;
    this._w = Math.cos(halfAngle);
    this._onChangeCallback();
    return this;
  }
  setFromRotationMatrix(m) {
    const te = m.elements, m11 = te[0], m12 = te[4], m13 = te[8], m21 = te[1], m22 = te[5], m23 = te[9], m31 = te[2], m32 = te[6], m33 = te[10], trace2 = m11 + m22 + m33;
    if (trace2 > 0) {
      const s = 0.5 / Math.sqrt(trace2 + 1);
      this._w = 0.25 / s;
      this._x = (m32 - m23) * s;
      this._y = (m13 - m31) * s;
      this._z = (m21 - m12) * s;
    } else if (m11 > m22 && m11 > m33) {
      const s = 2 * Math.sqrt(1 + m11 - m22 - m33);
      this._w = (m32 - m23) / s;
      this._x = 0.25 * s;
      this._y = (m12 + m21) / s;
      this._z = (m13 + m31) / s;
    } else if (m22 > m33) {
      const s = 2 * Math.sqrt(1 + m22 - m11 - m33);
      this._w = (m13 - m31) / s;
      this._x = (m12 + m21) / s;
      this._y = 0.25 * s;
      this._z = (m23 + m32) / s;
    } else {
      const s = 2 * Math.sqrt(1 + m33 - m11 - m22);
      this._w = (m21 - m12) / s;
      this._x = (m13 + m31) / s;
      this._y = (m23 + m32) / s;
      this._z = 0.25 * s;
    }
    this._onChangeCallback();
    return this;
  }
  setFromUnitVectors(vFrom, vTo) {
    let r = vFrom.dot(vTo) + 1;
    if (r < Number.EPSILON) {
      r = 0;
      if (Math.abs(vFrom.x) > Math.abs(vFrom.z)) {
        this._x = -vFrom.y;
        this._y = vFrom.x;
        this._z = 0;
        this._w = r;
      } else {
        this._x = 0;
        this._y = -vFrom.z;
        this._z = vFrom.y;
        this._w = r;
      }
    } else {
      this._x = vFrom.y * vTo.z - vFrom.z * vTo.y;
      this._y = vFrom.z * vTo.x - vFrom.x * vTo.z;
      this._z = vFrom.x * vTo.y - vFrom.y * vTo.x;
      this._w = r;
    }
    return this.normalize();
  }
  angleTo(q) {
    return 2 * Math.acos(Math.abs(clamp(this.dot(q), -1, 1)));
  }
  rotateTowards(q, step) {
    const angle = this.angleTo(q);
    if (angle === 0) return this;
    const t = Math.min(1, step / angle);
    this.slerp(q, t);
    return this;
  }
  identity() {
    return this.set(0, 0, 0, 1);
  }
  invert() {
    return this.conjugate();
  }
  conjugate() {
    this._x *= -1;
    this._y *= -1;
    this._z *= -1;
    this._onChangeCallback();
    return this;
  }
  dot(v) {
    return this._x * v._x + this._y * v._y + this._z * v._z + this._w * v._w;
  }
  lengthSq() {
    return this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w;
  }
  length() {
    return Math.sqrt(this._x * this._x + this._y * this._y + this._z * this._z + this._w * this._w);
  }
  normalize() {
    let l = this.length();
    if (l === 0) {
      this._x = 0;
      this._y = 0;
      this._z = 0;
      this._w = 1;
    } else {
      l = 1 / l;
      this._x = this._x * l;
      this._y = this._y * l;
      this._z = this._z * l;
      this._w = this._w * l;
    }
    this._onChangeCallback();
    return this;
  }
  multiply(q) {
    return this.multiplyQuaternions(this, q);
  }
  premultiply(q) {
    return this.multiplyQuaternions(q, this);
  }
  multiplyQuaternions(a, b) {
    const qax = a._x, qay = a._y, qaz = a._z, qaw = a._w;
    const qbx = b._x, qby = b._y, qbz = b._z, qbw = b._w;
    this._x = qax * qbw + qaw * qbx + qay * qbz - qaz * qby;
    this._y = qay * qbw + qaw * qby + qaz * qbx - qax * qbz;
    this._z = qaz * qbw + qaw * qbz + qax * qby - qay * qbx;
    this._w = qaw * qbw - qax * qbx - qay * qby - qaz * qbz;
    this._onChangeCallback();
    return this;
  }
  slerp(qb, t) {
    if (t === 0) return this;
    if (t === 1) return this.copy(qb);
    const x = this._x, y = this._y, z = this._z, w = this._w;
    let cosHalfTheta = w * qb._w + x * qb._x + y * qb._y + z * qb._z;
    if (cosHalfTheta < 0) {
      this._w = -qb._w;
      this._x = -qb._x;
      this._y = -qb._y;
      this._z = -qb._z;
      cosHalfTheta = -cosHalfTheta;
    } else {
      this.copy(qb);
    }
    if (cosHalfTheta >= 1) {
      this._w = w;
      this._x = x;
      this._y = y;
      this._z = z;
      return this;
    }
    const sqrSinHalfTheta = 1 - cosHalfTheta * cosHalfTheta;
    if (sqrSinHalfTheta <= Number.EPSILON) {
      const s = 1 - t;
      this._w = s * w + t * this._w;
      this._x = s * x + t * this._x;
      this._y = s * y + t * this._y;
      this._z = s * z + t * this._z;
      this.normalize();
      return this;
    }
    const sinHalfTheta = Math.sqrt(sqrSinHalfTheta);
    const halfTheta = Math.atan2(sinHalfTheta, cosHalfTheta);
    const ratioA = Math.sin((1 - t) * halfTheta) / sinHalfTheta, ratioB = Math.sin(t * halfTheta) / sinHalfTheta;
    this._w = w * ratioA + this._w * ratioB;
    this._x = x * ratioA + this._x * ratioB;
    this._y = y * ratioA + this._y * ratioB;
    this._z = z * ratioA + this._z * ratioB;
    this._onChangeCallback();
    return this;
  }
  slerpQuaternions(qa, qb, t) {
    return this.copy(qa).slerp(qb, t);
  }
  random() {
    const theta1 = 2 * Math.PI * Math.random();
    const theta2 = 2 * Math.PI * Math.random();
    const x0 = Math.random();
    const r1 = Math.sqrt(1 - x0);
    const r2 = Math.sqrt(x0);
    return this.set(
      r1 * Math.sin(theta1),
      r1 * Math.cos(theta1),
      r2 * Math.sin(theta2),
      r2 * Math.cos(theta2)
    );
  }
  equals(quaternion) {
    return quaternion._x === this._x && quaternion._y === this._y && quaternion._z === this._z && quaternion._w === this._w;
  }
  fromArray(array, offset = 0) {
    this._x = array[offset];
    this._y = array[offset + 1];
    this._z = array[offset + 2];
    this._w = array[offset + 3];
    this._onChangeCallback();
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this._x;
    array[offset + 1] = this._y;
    array[offset + 2] = this._z;
    array[offset + 3] = this._w;
    return array;
  }
  fromBufferAttribute(attribute, index) {
    this._x = attribute.getX(index);
    this._y = attribute.getY(index);
    this._z = attribute.getZ(index);
    this._w = attribute.getW(index);
    this._onChangeCallback();
    return this;
  }
  toJSON() {
    return this.toArray();
  }
  _onChange(callback) {
    this._onChangeCallback = callback;
    return this;
  }
  _onChangeCallback() {
  }
  *[Symbol.iterator]() {
    yield this._x;
    yield this._y;
    yield this._z;
    yield this._w;
  }
};
var Vector3 = class _Vector3 {
  constructor(x = 0, y = 0, z = 0) {
    _Vector3.prototype.isVector3 = true;
    this.x = x;
    this.y = y;
    this.z = z;
  }
  set(x, y, z) {
    if (z === void 0) z = this.z;
    this.x = x;
    this.y = y;
    this.z = z;
    return this;
  }
  setScalar(scalar) {
    this.x = scalar;
    this.y = scalar;
    this.z = scalar;
    return this;
  }
  setX(x) {
    this.x = x;
    return this;
  }
  setY(y) {
    this.y = y;
    return this;
  }
  setZ(z) {
    this.z = z;
    return this;
  }
  setComponent(index, value) {
    switch (index) {
      case 0:
        this.x = value;
        break;
      case 1:
        this.y = value;
        break;
      case 2:
        this.z = value;
        break;
      default:
        throw new Error("index is out of range: " + index);
    }
    return this;
  }
  getComponent(index) {
    switch (index) {
      case 0:
        return this.x;
      case 1:
        return this.y;
      case 2:
        return this.z;
      default:
        throw new Error("index is out of range: " + index);
    }
  }
  clone() {
    return new this.constructor(this.x, this.y, this.z);
  }
  copy(v) {
    this.x = v.x;
    this.y = v.y;
    this.z = v.z;
    return this;
  }
  add(v) {
    this.x += v.x;
    this.y += v.y;
    this.z += v.z;
    return this;
  }
  addScalar(s) {
    this.x += s;
    this.y += s;
    this.z += s;
    return this;
  }
  addVectors(a, b) {
    this.x = a.x + b.x;
    this.y = a.y + b.y;
    this.z = a.z + b.z;
    return this;
  }
  addScaledVector(v, s) {
    this.x += v.x * s;
    this.y += v.y * s;
    this.z += v.z * s;
    return this;
  }
  sub(v) {
    this.x -= v.x;
    this.y -= v.y;
    this.z -= v.z;
    return this;
  }
  subScalar(s) {
    this.x -= s;
    this.y -= s;
    this.z -= s;
    return this;
  }
  subVectors(a, b) {
    this.x = a.x - b.x;
    this.y = a.y - b.y;
    this.z = a.z - b.z;
    return this;
  }
  multiply(v) {
    this.x *= v.x;
    this.y *= v.y;
    this.z *= v.z;
    return this;
  }
  multiplyScalar(scalar) {
    this.x *= scalar;
    this.y *= scalar;
    this.z *= scalar;
    return this;
  }
  multiplyVectors(a, b) {
    this.x = a.x * b.x;
    this.y = a.y * b.y;
    this.z = a.z * b.z;
    return this;
  }
  applyEuler(euler) {
    return this.applyQuaternion(_quaternion$4.setFromEuler(euler));
  }
  applyAxisAngle(axis, angle) {
    return this.applyQuaternion(_quaternion$4.setFromAxisAngle(axis, angle));
  }
  applyMatrix3(m) {
    const x = this.x, y = this.y, z = this.z;
    const e = m.elements;
    this.x = e[0] * x + e[3] * y + e[6] * z;
    this.y = e[1] * x + e[4] * y + e[7] * z;
    this.z = e[2] * x + e[5] * y + e[8] * z;
    return this;
  }
  applyNormalMatrix(m) {
    return this.applyMatrix3(m).normalize();
  }
  applyMatrix4(m) {
    const x = this.x, y = this.y, z = this.z;
    const e = m.elements;
    const w = 1 / (e[3] * x + e[7] * y + e[11] * z + e[15]);
    this.x = (e[0] * x + e[4] * y + e[8] * z + e[12]) * w;
    this.y = (e[1] * x + e[5] * y + e[9] * z + e[13]) * w;
    this.z = (e[2] * x + e[6] * y + e[10] * z + e[14]) * w;
    return this;
  }
  applyQuaternion(q) {
    const vx = this.x, vy = this.y, vz = this.z;
    const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
    const tx = 2 * (qy * vz - qz * vy);
    const ty = 2 * (qz * vx - qx * vz);
    const tz = 2 * (qx * vy - qy * vx);
    this.x = vx + qw * tx + qy * tz - qz * ty;
    this.y = vy + qw * ty + qz * tx - qx * tz;
    this.z = vz + qw * tz + qx * ty - qy * tx;
    return this;
  }
  project(camera) {
    return this.applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix);
  }
  unproject(camera) {
    return this.applyMatrix4(camera.projectionMatrixInverse).applyMatrix4(camera.matrixWorld);
  }
  transformDirection(m) {
    const x = this.x, y = this.y, z = this.z;
    const e = m.elements;
    this.x = e[0] * x + e[4] * y + e[8] * z;
    this.y = e[1] * x + e[5] * y + e[9] * z;
    this.z = e[2] * x + e[6] * y + e[10] * z;
    return this.normalize();
  }
  divide(v) {
    this.x /= v.x;
    this.y /= v.y;
    this.z /= v.z;
    return this;
  }
  divideScalar(scalar) {
    return this.multiplyScalar(1 / scalar);
  }
  min(v) {
    this.x = Math.min(this.x, v.x);
    this.y = Math.min(this.y, v.y);
    this.z = Math.min(this.z, v.z);
    return this;
  }
  max(v) {
    this.x = Math.max(this.x, v.x);
    this.y = Math.max(this.y, v.y);
    this.z = Math.max(this.z, v.z);
    return this;
  }
  clamp(min, max) {
    this.x = Math.max(min.x, Math.min(max.x, this.x));
    this.y = Math.max(min.y, Math.min(max.y, this.y));
    this.z = Math.max(min.z, Math.min(max.z, this.z));
    return this;
  }
  clampScalar(minVal, maxVal) {
    this.x = Math.max(minVal, Math.min(maxVal, this.x));
    this.y = Math.max(minVal, Math.min(maxVal, this.y));
    this.z = Math.max(minVal, Math.min(maxVal, this.z));
    return this;
  }
  clampLength(min, max) {
    const length = this.length();
    return this.divideScalar(length || 1).multiplyScalar(Math.max(min, Math.min(max, length)));
  }
  floor() {
    this.x = Math.floor(this.x);
    this.y = Math.floor(this.y);
    this.z = Math.floor(this.z);
    return this;
  }
  ceil() {
    this.x = Math.ceil(this.x);
    this.y = Math.ceil(this.y);
    this.z = Math.ceil(this.z);
    return this;
  }
  round() {
    this.x = Math.round(this.x);
    this.y = Math.round(this.y);
    this.z = Math.round(this.z);
    return this;
  }
  roundToZero() {
    this.x = Math.trunc(this.x);
    this.y = Math.trunc(this.y);
    this.z = Math.trunc(this.z);
    return this;
  }
  negate() {
    this.x = -this.x;
    this.y = -this.y;
    this.z = -this.z;
    return this;
  }
  dot(v) {
    return this.x * v.x + this.y * v.y + this.z * v.z;
  }
  // TODO lengthSquared?
  lengthSq() {
    return this.x * this.x + this.y * this.y + this.z * this.z;
  }
  length() {
    return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z);
  }
  manhattanLength() {
    return Math.abs(this.x) + Math.abs(this.y) + Math.abs(this.z);
  }
  normalize() {
    return this.divideScalar(this.length() || 1);
  }
  setLength(length) {
    return this.normalize().multiplyScalar(length);
  }
  lerp(v, alpha) {
    this.x += (v.x - this.x) * alpha;
    this.y += (v.y - this.y) * alpha;
    this.z += (v.z - this.z) * alpha;
    return this;
  }
  lerpVectors(v1, v2, alpha) {
    this.x = v1.x + (v2.x - v1.x) * alpha;
    this.y = v1.y + (v2.y - v1.y) * alpha;
    this.z = v1.z + (v2.z - v1.z) * alpha;
    return this;
  }
  cross(v) {
    return this.crossVectors(this, v);
  }
  crossVectors(a, b) {
    const ax = a.x, ay = a.y, az = a.z;
    const bx = b.x, by = b.y, bz = b.z;
    this.x = ay * bz - az * by;
    this.y = az * bx - ax * bz;
    this.z = ax * by - ay * bx;
    return this;
  }
  projectOnVector(v) {
    const denominator = v.lengthSq();
    if (denominator === 0) return this.set(0, 0, 0);
    const scalar = v.dot(this) / denominator;
    return this.copy(v).multiplyScalar(scalar);
  }
  projectOnPlane(planeNormal) {
    _vector$c.copy(this).projectOnVector(planeNormal);
    return this.sub(_vector$c);
  }
  reflect(normal) {
    return this.sub(_vector$c.copy(normal).multiplyScalar(2 * this.dot(normal)));
  }
  angleTo(v) {
    const denominator = Math.sqrt(this.lengthSq() * v.lengthSq());
    if (denominator === 0) return Math.PI / 2;
    const theta = this.dot(v) / denominator;
    return Math.acos(clamp(theta, -1, 1));
  }
  distanceTo(v) {
    return Math.sqrt(this.distanceToSquared(v));
  }
  distanceToSquared(v) {
    const dx = this.x - v.x, dy = this.y - v.y, dz = this.z - v.z;
    return dx * dx + dy * dy + dz * dz;
  }
  manhattanDistanceTo(v) {
    return Math.abs(this.x - v.x) + Math.abs(this.y - v.y) + Math.abs(this.z - v.z);
  }
  setFromSpherical(s) {
    return this.setFromSphericalCoords(s.radius, s.phi, s.theta);
  }
  setFromSphericalCoords(radius, phi, theta) {
    const sinPhiRadius = Math.sin(phi) * radius;
    this.x = sinPhiRadius * Math.sin(theta);
    this.y = Math.cos(phi) * radius;
    this.z = sinPhiRadius * Math.cos(theta);
    return this;
  }
  setFromCylindrical(c) {
    return this.setFromCylindricalCoords(c.radius, c.theta, c.y);
  }
  setFromCylindricalCoords(radius, theta, y) {
    this.x = radius * Math.sin(theta);
    this.y = y;
    this.z = radius * Math.cos(theta);
    return this;
  }
  setFromMatrixPosition(m) {
    const e = m.elements;
    this.x = e[12];
    this.y = e[13];
    this.z = e[14];
    return this;
  }
  setFromMatrixScale(m) {
    const sx = this.setFromMatrixColumn(m, 0).length();
    const sy = this.setFromMatrixColumn(m, 1).length();
    const sz = this.setFromMatrixColumn(m, 2).length();
    this.x = sx;
    this.y = sy;
    this.z = sz;
    return this;
  }
  setFromMatrixColumn(m, index) {
    return this.fromArray(m.elements, index * 4);
  }
  setFromMatrix3Column(m, index) {
    return this.fromArray(m.elements, index * 3);
  }
  setFromEuler(e) {
    this.x = e._x;
    this.y = e._y;
    this.z = e._z;
    return this;
  }
  setFromColor(c) {
    this.x = c.r;
    this.y = c.g;
    this.z = c.b;
    return this;
  }
  equals(v) {
    return v.x === this.x && v.y === this.y && v.z === this.z;
  }
  fromArray(array, offset = 0) {
    this.x = array[offset];
    this.y = array[offset + 1];
    this.z = array[offset + 2];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.x;
    array[offset + 1] = this.y;
    array[offset + 2] = this.z;
    return array;
  }
  fromBufferAttribute(attribute, index) {
    this.x = attribute.getX(index);
    this.y = attribute.getY(index);
    this.z = attribute.getZ(index);
    return this;
  }
  random() {
    this.x = Math.random();
    this.y = Math.random();
    this.z = Math.random();
    return this;
  }
  randomDirection() {
    const theta = Math.random() * Math.PI * 2;
    const u = Math.random() * 2 - 1;
    const c = Math.sqrt(1 - u * u);
    this.x = c * Math.cos(theta);
    this.y = u;
    this.z = c * Math.sin(theta);
    return this;
  }
  *[Symbol.iterator]() {
    yield this.x;
    yield this.y;
    yield this.z;
  }
};
var _vector$c = /* @__PURE__ */ new Vector3();
var _quaternion$4 = /* @__PURE__ */ new Quaternion();
var Box3 = class {
  constructor(min = new Vector3(Infinity, Infinity, Infinity), max = new Vector3(-Infinity, -Infinity, -Infinity)) {
    this.isBox3 = true;
    this.min = min;
    this.max = max;
  }
  set(min, max) {
    this.min.copy(min);
    this.max.copy(max);
    return this;
  }
  setFromArray(array) {
    this.makeEmpty();
    for (let i = 0, il = array.length; i < il; i += 3) {
      this.expandByPoint(_vector$b.fromArray(array, i));
    }
    return this;
  }
  setFromBufferAttribute(attribute) {
    this.makeEmpty();
    for (let i = 0, il = attribute.count; i < il; i++) {
      this.expandByPoint(_vector$b.fromBufferAttribute(attribute, i));
    }
    return this;
  }
  setFromPoints(points) {
    this.makeEmpty();
    for (let i = 0, il = points.length; i < il; i++) {
      this.expandByPoint(points[i]);
    }
    return this;
  }
  setFromCenterAndSize(center, size2) {
    const halfSize = _vector$b.copy(size2).multiplyScalar(0.5);
    this.min.copy(center).sub(halfSize);
    this.max.copy(center).add(halfSize);
    return this;
  }
  setFromObject(object, precise = false) {
    this.makeEmpty();
    return this.expandByObject(object, precise);
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(box) {
    this.min.copy(box.min);
    this.max.copy(box.max);
    return this;
  }
  makeEmpty() {
    this.min.x = this.min.y = this.min.z = Infinity;
    this.max.x = this.max.y = this.max.z = -Infinity;
    return this;
  }
  isEmpty() {
    return this.max.x < this.min.x || this.max.y < this.min.y || this.max.z < this.min.z;
  }
  getCenter(target) {
    return this.isEmpty() ? target.set(0, 0, 0) : target.addVectors(this.min, this.max).multiplyScalar(0.5);
  }
  getSize(target) {
    return this.isEmpty() ? target.set(0, 0, 0) : target.subVectors(this.max, this.min);
  }
  expandByPoint(point) {
    this.min.min(point);
    this.max.max(point);
    return this;
  }
  expandByVector(vector) {
    this.min.sub(vector);
    this.max.add(vector);
    return this;
  }
  expandByScalar(scalar) {
    this.min.addScalar(-scalar);
    this.max.addScalar(scalar);
    return this;
  }
  expandByObject(object, precise = false) {
    object.updateWorldMatrix(false, false);
    const geometry = object.geometry;
    if (geometry !== void 0) {
      const positionAttribute = geometry.getAttribute("position");
      if (precise === true && positionAttribute !== void 0 && object.isInstancedMesh !== true) {
        for (let i = 0, l = positionAttribute.count; i < l; i++) {
          if (object.isMesh === true) {
            object.getVertexPosition(i, _vector$b);
          } else {
            _vector$b.fromBufferAttribute(positionAttribute, i);
          }
          _vector$b.applyMatrix4(object.matrixWorld);
          this.expandByPoint(_vector$b);
        }
      } else {
        if (object.boundingBox !== void 0) {
          if (object.boundingBox === null) {
            object.computeBoundingBox();
          }
          _box$4.copy(object.boundingBox);
        } else {
          if (geometry.boundingBox === null) {
            geometry.computeBoundingBox();
          }
          _box$4.copy(geometry.boundingBox);
        }
        _box$4.applyMatrix4(object.matrixWorld);
        this.union(_box$4);
      }
    }
    const children = object.children;
    for (let i = 0, l = children.length; i < l; i++) {
      this.expandByObject(children[i], precise);
    }
    return this;
  }
  containsPoint(point) {
    return point.x >= this.min.x && point.x <= this.max.x && point.y >= this.min.y && point.y <= this.max.y && point.z >= this.min.z && point.z <= this.max.z;
  }
  containsBox(box) {
    return this.min.x <= box.min.x && box.max.x <= this.max.x && this.min.y <= box.min.y && box.max.y <= this.max.y && this.min.z <= box.min.z && box.max.z <= this.max.z;
  }
  getParameter(point, target) {
    return target.set(
      (point.x - this.min.x) / (this.max.x - this.min.x),
      (point.y - this.min.y) / (this.max.y - this.min.y),
      (point.z - this.min.z) / (this.max.z - this.min.z)
    );
  }
  intersectsBox(box) {
    return box.max.x >= this.min.x && box.min.x <= this.max.x && box.max.y >= this.min.y && box.min.y <= this.max.y && box.max.z >= this.min.z && box.min.z <= this.max.z;
  }
  intersectsSphere(sphere) {
    this.clampPoint(sphere.center, _vector$b);
    return _vector$b.distanceToSquared(sphere.center) <= sphere.radius * sphere.radius;
  }
  intersectsPlane(plane) {
    let min, max;
    if (plane.normal.x > 0) {
      min = plane.normal.x * this.min.x;
      max = plane.normal.x * this.max.x;
    } else {
      min = plane.normal.x * this.max.x;
      max = plane.normal.x * this.min.x;
    }
    if (plane.normal.y > 0) {
      min += plane.normal.y * this.min.y;
      max += plane.normal.y * this.max.y;
    } else {
      min += plane.normal.y * this.max.y;
      max += plane.normal.y * this.min.y;
    }
    if (plane.normal.z > 0) {
      min += plane.normal.z * this.min.z;
      max += plane.normal.z * this.max.z;
    } else {
      min += plane.normal.z * this.max.z;
      max += plane.normal.z * this.min.z;
    }
    return min <= -plane.constant && max >= -plane.constant;
  }
  intersectsTriangle(triangle) {
    if (this.isEmpty()) {
      return false;
    }
    this.getCenter(_center);
    _extents.subVectors(this.max, _center);
    _v0$3.subVectors(triangle.a, _center);
    _v1$7.subVectors(triangle.b, _center);
    _v2$4.subVectors(triangle.c, _center);
    _f0.subVectors(_v1$7, _v0$3);
    _f1.subVectors(_v2$4, _v1$7);
    _f2.subVectors(_v0$3, _v2$4);
    let axes = [
      0,
      -_f0.z,
      _f0.y,
      0,
      -_f1.z,
      _f1.y,
      0,
      -_f2.z,
      _f2.y,
      _f0.z,
      0,
      -_f0.x,
      _f1.z,
      0,
      -_f1.x,
      _f2.z,
      0,
      -_f2.x,
      -_f0.y,
      _f0.x,
      0,
      -_f1.y,
      _f1.x,
      0,
      -_f2.y,
      _f2.x,
      0
    ];
    if (!satForAxes(axes, _v0$3, _v1$7, _v2$4, _extents)) {
      return false;
    }
    axes = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    if (!satForAxes(axes, _v0$3, _v1$7, _v2$4, _extents)) {
      return false;
    }
    _triangleNormal.crossVectors(_f0, _f1);
    axes = [_triangleNormal.x, _triangleNormal.y, _triangleNormal.z];
    return satForAxes(axes, _v0$3, _v1$7, _v2$4, _extents);
  }
  clampPoint(point, target) {
    return target.copy(point).clamp(this.min, this.max);
  }
  distanceToPoint(point) {
    return this.clampPoint(point, _vector$b).distanceTo(point);
  }
  getBoundingSphere(target) {
    if (this.isEmpty()) {
      target.makeEmpty();
    } else {
      this.getCenter(target.center);
      target.radius = this.getSize(_vector$b).length() * 0.5;
    }
    return target;
  }
  intersect(box) {
    this.min.max(box.min);
    this.max.min(box.max);
    if (this.isEmpty()) this.makeEmpty();
    return this;
  }
  union(box) {
    this.min.min(box.min);
    this.max.max(box.max);
    return this;
  }
  applyMatrix4(matrix) {
    if (this.isEmpty()) return this;
    _points[0].set(this.min.x, this.min.y, this.min.z).applyMatrix4(matrix);
    _points[1].set(this.min.x, this.min.y, this.max.z).applyMatrix4(matrix);
    _points[2].set(this.min.x, this.max.y, this.min.z).applyMatrix4(matrix);
    _points[3].set(this.min.x, this.max.y, this.max.z).applyMatrix4(matrix);
    _points[4].set(this.max.x, this.min.y, this.min.z).applyMatrix4(matrix);
    _points[5].set(this.max.x, this.min.y, this.max.z).applyMatrix4(matrix);
    _points[6].set(this.max.x, this.max.y, this.min.z).applyMatrix4(matrix);
    _points[7].set(this.max.x, this.max.y, this.max.z).applyMatrix4(matrix);
    this.setFromPoints(_points);
    return this;
  }
  translate(offset) {
    this.min.add(offset);
    this.max.add(offset);
    return this;
  }
  equals(box) {
    return box.min.equals(this.min) && box.max.equals(this.max);
  }
};
var _points = [
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3(),
  /* @__PURE__ */ new Vector3()
];
var _vector$b = /* @__PURE__ */ new Vector3();
var _box$4 = /* @__PURE__ */ new Box3();
var _v0$3 = /* @__PURE__ */ new Vector3();
var _v1$7 = /* @__PURE__ */ new Vector3();
var _v2$4 = /* @__PURE__ */ new Vector3();
var _f0 = /* @__PURE__ */ new Vector3();
var _f1 = /* @__PURE__ */ new Vector3();
var _f2 = /* @__PURE__ */ new Vector3();
var _center = /* @__PURE__ */ new Vector3();
var _extents = /* @__PURE__ */ new Vector3();
var _triangleNormal = /* @__PURE__ */ new Vector3();
var _testAxis = /* @__PURE__ */ new Vector3();
function satForAxes(axes, v0, v1, v2, extents) {
  for (let i = 0, j = axes.length - 3; i <= j; i += 3) {
    _testAxis.fromArray(axes, i);
    const r = extents.x * Math.abs(_testAxis.x) + extents.y * Math.abs(_testAxis.y) + extents.z * Math.abs(_testAxis.z);
    const p0 = v0.dot(_testAxis);
    const p1 = v1.dot(_testAxis);
    const p2 = v2.dot(_testAxis);
    if (Math.max(-Math.max(p0, p1, p2), Math.min(p0, p1, p2)) > r) {
      return false;
    }
  }
  return true;
}
var _box$3 = /* @__PURE__ */ new Box3();
var _v1$6 = /* @__PURE__ */ new Vector3();
var _v2$3 = /* @__PURE__ */ new Vector3();
var Sphere = class {
  constructor(center = new Vector3(), radius = -1) {
    this.isSphere = true;
    this.center = center;
    this.radius = radius;
  }
  set(center, radius) {
    this.center.copy(center);
    this.radius = radius;
    return this;
  }
  setFromPoints(points, optionalCenter) {
    const center = this.center;
    if (optionalCenter !== void 0) {
      center.copy(optionalCenter);
    } else {
      _box$3.setFromPoints(points).getCenter(center);
    }
    let maxRadiusSq = 0;
    for (let i = 0, il = points.length; i < il; i++) {
      maxRadiusSq = Math.max(maxRadiusSq, center.distanceToSquared(points[i]));
    }
    this.radius = Math.sqrt(maxRadiusSq);
    return this;
  }
  copy(sphere) {
    this.center.copy(sphere.center);
    this.radius = sphere.radius;
    return this;
  }
  isEmpty() {
    return this.radius < 0;
  }
  makeEmpty() {
    this.center.set(0, 0, 0);
    this.radius = -1;
    return this;
  }
  containsPoint(point) {
    return point.distanceToSquared(this.center) <= this.radius * this.radius;
  }
  distanceToPoint(point) {
    return point.distanceTo(this.center) - this.radius;
  }
  intersectsSphere(sphere) {
    const radiusSum = this.radius + sphere.radius;
    return sphere.center.distanceToSquared(this.center) <= radiusSum * radiusSum;
  }
  intersectsBox(box) {
    return box.intersectsSphere(this);
  }
  intersectsPlane(plane) {
    return Math.abs(plane.distanceToPoint(this.center)) <= this.radius;
  }
  clampPoint(point, target) {
    const deltaLengthSq = this.center.distanceToSquared(point);
    target.copy(point);
    if (deltaLengthSq > this.radius * this.radius) {
      target.sub(this.center).normalize();
      target.multiplyScalar(this.radius).add(this.center);
    }
    return target;
  }
  getBoundingBox(target) {
    if (this.isEmpty()) {
      target.makeEmpty();
      return target;
    }
    target.set(this.center, this.center);
    target.expandByScalar(this.radius);
    return target;
  }
  applyMatrix4(matrix) {
    this.center.applyMatrix4(matrix);
    this.radius = this.radius * matrix.getMaxScaleOnAxis();
    return this;
  }
  translate(offset) {
    this.center.add(offset);
    return this;
  }
  expandByPoint(point) {
    if (this.isEmpty()) {
      this.center.copy(point);
      this.radius = 0;
      return this;
    }
    _v1$6.subVectors(point, this.center);
    const lengthSq = _v1$6.lengthSq();
    if (lengthSq > this.radius * this.radius) {
      const length = Math.sqrt(lengthSq);
      const delta = (length - this.radius) * 0.5;
      this.center.addScaledVector(_v1$6, delta / length);
      this.radius += delta;
    }
    return this;
  }
  union(sphere) {
    if (sphere.isEmpty()) {
      return this;
    }
    if (this.isEmpty()) {
      this.copy(sphere);
      return this;
    }
    if (this.center.equals(sphere.center) === true) {
      this.radius = Math.max(this.radius, sphere.radius);
    } else {
      _v2$3.subVectors(sphere.center, this.center).setLength(sphere.radius);
      this.expandByPoint(_v1$6.copy(sphere.center).add(_v2$3));
      this.expandByPoint(_v1$6.copy(sphere.center).sub(_v2$3));
    }
    return this;
  }
  equals(sphere) {
    return sphere.center.equals(this.center) && sphere.radius === this.radius;
  }
  clone() {
    return new this.constructor().copy(this);
  }
};
var _vector$a = /* @__PURE__ */ new Vector3();
var _segCenter = /* @__PURE__ */ new Vector3();
var _segDir = /* @__PURE__ */ new Vector3();
var _diff = /* @__PURE__ */ new Vector3();
var _edge1 = /* @__PURE__ */ new Vector3();
var _edge2 = /* @__PURE__ */ new Vector3();
var _normal$1 = /* @__PURE__ */ new Vector3();
var Ray = class {
  constructor(origin = new Vector3(), direction = new Vector3(0, 0, -1)) {
    this.origin = origin;
    this.direction = direction;
  }
  set(origin, direction) {
    this.origin.copy(origin);
    this.direction.copy(direction);
    return this;
  }
  copy(ray) {
    this.origin.copy(ray.origin);
    this.direction.copy(ray.direction);
    return this;
  }
  at(t, target) {
    return target.copy(this.origin).addScaledVector(this.direction, t);
  }
  lookAt(v) {
    this.direction.copy(v).sub(this.origin).normalize();
    return this;
  }
  recast(t) {
    this.origin.copy(this.at(t, _vector$a));
    return this;
  }
  closestPointToPoint(point, target) {
    target.subVectors(point, this.origin);
    const directionDistance = target.dot(this.direction);
    if (directionDistance < 0) {
      return target.copy(this.origin);
    }
    return target.copy(this.origin).addScaledVector(this.direction, directionDistance);
  }
  distanceToPoint(point) {
    return Math.sqrt(this.distanceSqToPoint(point));
  }
  distanceSqToPoint(point) {
    const directionDistance = _vector$a.subVectors(point, this.origin).dot(this.direction);
    if (directionDistance < 0) {
      return this.origin.distanceToSquared(point);
    }
    _vector$a.copy(this.origin).addScaledVector(this.direction, directionDistance);
    return _vector$a.distanceToSquared(point);
  }
  distanceSqToSegment(v0, v1, optionalPointOnRay, optionalPointOnSegment) {
    _segCenter.copy(v0).add(v1).multiplyScalar(0.5);
    _segDir.copy(v1).sub(v0).normalize();
    _diff.copy(this.origin).sub(_segCenter);
    const segExtent = v0.distanceTo(v1) * 0.5;
    const a01 = -this.direction.dot(_segDir);
    const b0 = _diff.dot(this.direction);
    const b1 = -_diff.dot(_segDir);
    const c = _diff.lengthSq();
    const det = Math.abs(1 - a01 * a01);
    let s0, s1, sqrDist, extDet;
    if (det > 0) {
      s0 = a01 * b1 - b0;
      s1 = a01 * b0 - b1;
      extDet = segExtent * det;
      if (s0 >= 0) {
        if (s1 >= -extDet) {
          if (s1 <= extDet) {
            const invDet = 1 / det;
            s0 *= invDet;
            s1 *= invDet;
            sqrDist = s0 * (s0 + a01 * s1 + 2 * b0) + s1 * (a01 * s0 + s1 + 2 * b1) + c;
          } else {
            s1 = segExtent;
            s0 = Math.max(0, -(a01 * s1 + b0));
            sqrDist = -s0 * s0 + s1 * (s1 + 2 * b1) + c;
          }
        } else {
          s1 = -segExtent;
          s0 = Math.max(0, -(a01 * s1 + b0));
          sqrDist = -s0 * s0 + s1 * (s1 + 2 * b1) + c;
        }
      } else {
        if (s1 <= -extDet) {
          s0 = Math.max(0, -(-a01 * segExtent + b0));
          s1 = s0 > 0 ? -segExtent : Math.min(Math.max(-segExtent, -b1), segExtent);
          sqrDist = -s0 * s0 + s1 * (s1 + 2 * b1) + c;
        } else if (s1 <= extDet) {
          s0 = 0;
          s1 = Math.min(Math.max(-segExtent, -b1), segExtent);
          sqrDist = s1 * (s1 + 2 * b1) + c;
        } else {
          s0 = Math.max(0, -(a01 * segExtent + b0));
          s1 = s0 > 0 ? segExtent : Math.min(Math.max(-segExtent, -b1), segExtent);
          sqrDist = -s0 * s0 + s1 * (s1 + 2 * b1) + c;
        }
      }
    } else {
      s1 = a01 > 0 ? -segExtent : segExtent;
      s0 = Math.max(0, -(a01 * s1 + b0));
      sqrDist = -s0 * s0 + s1 * (s1 + 2 * b1) + c;
    }
    if (optionalPointOnRay) {
      optionalPointOnRay.copy(this.origin).addScaledVector(this.direction, s0);
    }
    if (optionalPointOnSegment) {
      optionalPointOnSegment.copy(_segCenter).addScaledVector(_segDir, s1);
    }
    return sqrDist;
  }
  intersectSphere(sphere, target) {
    _vector$a.subVectors(sphere.center, this.origin);
    const tca = _vector$a.dot(this.direction);
    const d2 = _vector$a.dot(_vector$a) - tca * tca;
    const radius2 = sphere.radius * sphere.radius;
    if (d2 > radius2) return null;
    const thc = Math.sqrt(radius2 - d2);
    const t0 = tca - thc;
    const t1 = tca + thc;
    if (t1 < 0) return null;
    if (t0 < 0) return this.at(t1, target);
    return this.at(t0, target);
  }
  intersectsSphere(sphere) {
    return this.distanceSqToPoint(sphere.center) <= sphere.radius * sphere.radius;
  }
  distanceToPlane(plane) {
    const denominator = plane.normal.dot(this.direction);
    if (denominator === 0) {
      if (plane.distanceToPoint(this.origin) === 0) {
        return 0;
      }
      return null;
    }
    const t = -(this.origin.dot(plane.normal) + plane.constant) / denominator;
    return t >= 0 ? t : null;
  }
  intersectPlane(plane, target) {
    const t = this.distanceToPlane(plane);
    if (t === null) {
      return null;
    }
    return this.at(t, target);
  }
  intersectsPlane(plane) {
    const distToPoint = plane.distanceToPoint(this.origin);
    if (distToPoint === 0) {
      return true;
    }
    const denominator = plane.normal.dot(this.direction);
    if (denominator * distToPoint < 0) {
      return true;
    }
    return false;
  }
  intersectBox(box, target) {
    let tmin, tmax, tymin, tymax, tzmin, tzmax;
    const invdirx = 1 / this.direction.x, invdiry = 1 / this.direction.y, invdirz = 1 / this.direction.z;
    const origin = this.origin;
    if (invdirx >= 0) {
      tmin = (box.min.x - origin.x) * invdirx;
      tmax = (box.max.x - origin.x) * invdirx;
    } else {
      tmin = (box.max.x - origin.x) * invdirx;
      tmax = (box.min.x - origin.x) * invdirx;
    }
    if (invdiry >= 0) {
      tymin = (box.min.y - origin.y) * invdiry;
      tymax = (box.max.y - origin.y) * invdiry;
    } else {
      tymin = (box.max.y - origin.y) * invdiry;
      tymax = (box.min.y - origin.y) * invdiry;
    }
    if (tmin > tymax || tymin > tmax) return null;
    if (tymin > tmin || isNaN(tmin)) tmin = tymin;
    if (tymax < tmax || isNaN(tmax)) tmax = tymax;
    if (invdirz >= 0) {
      tzmin = (box.min.z - origin.z) * invdirz;
      tzmax = (box.max.z - origin.z) * invdirz;
    } else {
      tzmin = (box.max.z - origin.z) * invdirz;
      tzmax = (box.min.z - origin.z) * invdirz;
    }
    if (tmin > tzmax || tzmin > tmax) return null;
    if (tzmin > tmin || tmin !== tmin) tmin = tzmin;
    if (tzmax < tmax || tmax !== tmax) tmax = tzmax;
    if (tmax < 0) return null;
    return this.at(tmin >= 0 ? tmin : tmax, target);
  }
  intersectsBox(box) {
    return this.intersectBox(box, _vector$a) !== null;
  }
  intersectTriangle(a, b, c, backfaceCulling, target) {
    _edge1.subVectors(b, a);
    _edge2.subVectors(c, a);
    _normal$1.crossVectors(_edge1, _edge2);
    let DdN = this.direction.dot(_normal$1);
    let sign;
    if (DdN > 0) {
      if (backfaceCulling) return null;
      sign = 1;
    } else if (DdN < 0) {
      sign = -1;
      DdN = -DdN;
    } else {
      return null;
    }
    _diff.subVectors(this.origin, a);
    const DdQxE2 = sign * this.direction.dot(_edge2.crossVectors(_diff, _edge2));
    if (DdQxE2 < 0) {
      return null;
    }
    const DdE1xQ = sign * this.direction.dot(_edge1.cross(_diff));
    if (DdE1xQ < 0) {
      return null;
    }
    if (DdQxE2 + DdE1xQ > DdN) {
      return null;
    }
    const QdN = -sign * _diff.dot(_normal$1);
    if (QdN < 0) {
      return null;
    }
    return this.at(QdN / DdN, target);
  }
  applyMatrix4(matrix4) {
    this.origin.applyMatrix4(matrix4);
    this.direction.transformDirection(matrix4);
    return this;
  }
  equals(ray) {
    return ray.origin.equals(this.origin) && ray.direction.equals(this.direction);
  }
  clone() {
    return new this.constructor().copy(this);
  }
};
var Matrix4 = class _Matrix4 {
  constructor(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
    _Matrix4.prototype.isMatrix4 = true;
    this.elements = [
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1
    ];
    if (n11 !== void 0) {
      this.set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44);
    }
  }
  set(n11, n12, n13, n14, n21, n22, n23, n24, n31, n32, n33, n34, n41, n42, n43, n44) {
    const te = this.elements;
    te[0] = n11;
    te[4] = n12;
    te[8] = n13;
    te[12] = n14;
    te[1] = n21;
    te[5] = n22;
    te[9] = n23;
    te[13] = n24;
    te[2] = n31;
    te[6] = n32;
    te[10] = n33;
    te[14] = n34;
    te[3] = n41;
    te[7] = n42;
    te[11] = n43;
    te[15] = n44;
    return this;
  }
  identity() {
    this.set(
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  clone() {
    return new _Matrix4().fromArray(this.elements);
  }
  copy(m) {
    const te = this.elements;
    const me = m.elements;
    te[0] = me[0];
    te[1] = me[1];
    te[2] = me[2];
    te[3] = me[3];
    te[4] = me[4];
    te[5] = me[5];
    te[6] = me[6];
    te[7] = me[7];
    te[8] = me[8];
    te[9] = me[9];
    te[10] = me[10];
    te[11] = me[11];
    te[12] = me[12];
    te[13] = me[13];
    te[14] = me[14];
    te[15] = me[15];
    return this;
  }
  copyPosition(m) {
    const te = this.elements, me = m.elements;
    te[12] = me[12];
    te[13] = me[13];
    te[14] = me[14];
    return this;
  }
  setFromMatrix3(m) {
    const me = m.elements;
    this.set(
      me[0],
      me[3],
      me[6],
      0,
      me[1],
      me[4],
      me[7],
      0,
      me[2],
      me[5],
      me[8],
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  extractBasis(xAxis, yAxis, zAxis) {
    xAxis.setFromMatrixColumn(this, 0);
    yAxis.setFromMatrixColumn(this, 1);
    zAxis.setFromMatrixColumn(this, 2);
    return this;
  }
  makeBasis(xAxis, yAxis, zAxis) {
    this.set(
      xAxis.x,
      yAxis.x,
      zAxis.x,
      0,
      xAxis.y,
      yAxis.y,
      zAxis.y,
      0,
      xAxis.z,
      yAxis.z,
      zAxis.z,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  extractRotation(m) {
    const te = this.elements;
    const me = m.elements;
    const scaleX = 1 / _v1$5.setFromMatrixColumn(m, 0).length();
    const scaleY = 1 / _v1$5.setFromMatrixColumn(m, 1).length();
    const scaleZ = 1 / _v1$5.setFromMatrixColumn(m, 2).length();
    te[0] = me[0] * scaleX;
    te[1] = me[1] * scaleX;
    te[2] = me[2] * scaleX;
    te[3] = 0;
    te[4] = me[4] * scaleY;
    te[5] = me[5] * scaleY;
    te[6] = me[6] * scaleY;
    te[7] = 0;
    te[8] = me[8] * scaleZ;
    te[9] = me[9] * scaleZ;
    te[10] = me[10] * scaleZ;
    te[11] = 0;
    te[12] = 0;
    te[13] = 0;
    te[14] = 0;
    te[15] = 1;
    return this;
  }
  makeRotationFromEuler(euler) {
    const te = this.elements;
    const x = euler.x, y = euler.y, z = euler.z;
    const a = Math.cos(x), b = Math.sin(x);
    const c = Math.cos(y), d = Math.sin(y);
    const e = Math.cos(z), f = Math.sin(z);
    if (euler.order === "XYZ") {
      const ae = a * e, af = a * f, be = b * e, bf = b * f;
      te[0] = c * e;
      te[4] = -c * f;
      te[8] = d;
      te[1] = af + be * d;
      te[5] = ae - bf * d;
      te[9] = -b * c;
      te[2] = bf - ae * d;
      te[6] = be + af * d;
      te[10] = a * c;
    } else if (euler.order === "YXZ") {
      const ce = c * e, cf = c * f, de = d * e, df = d * f;
      te[0] = ce + df * b;
      te[4] = de * b - cf;
      te[8] = a * d;
      te[1] = a * f;
      te[5] = a * e;
      te[9] = -b;
      te[2] = cf * b - de;
      te[6] = df + ce * b;
      te[10] = a * c;
    } else if (euler.order === "ZXY") {
      const ce = c * e, cf = c * f, de = d * e, df = d * f;
      te[0] = ce - df * b;
      te[4] = -a * f;
      te[8] = de + cf * b;
      te[1] = cf + de * b;
      te[5] = a * e;
      te[9] = df - ce * b;
      te[2] = -a * d;
      te[6] = b;
      te[10] = a * c;
    } else if (euler.order === "ZYX") {
      const ae = a * e, af = a * f, be = b * e, bf = b * f;
      te[0] = c * e;
      te[4] = be * d - af;
      te[8] = ae * d + bf;
      te[1] = c * f;
      te[5] = bf * d + ae;
      te[9] = af * d - be;
      te[2] = -d;
      te[6] = b * c;
      te[10] = a * c;
    } else if (euler.order === "YZX") {
      const ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te[0] = c * e;
      te[4] = bd - ac * f;
      te[8] = bc * f + ad;
      te[1] = f;
      te[5] = a * e;
      te[9] = -b * e;
      te[2] = -d * e;
      te[6] = ad * f + bc;
      te[10] = ac - bd * f;
    } else if (euler.order === "XZY") {
      const ac = a * c, ad = a * d, bc = b * c, bd = b * d;
      te[0] = c * e;
      te[4] = -f;
      te[8] = d * e;
      te[1] = ac * f + bd;
      te[5] = a * e;
      te[9] = ad * f - bc;
      te[2] = bc * f - ad;
      te[6] = b * e;
      te[10] = bd * f + ac;
    }
    te[3] = 0;
    te[7] = 0;
    te[11] = 0;
    te[12] = 0;
    te[13] = 0;
    te[14] = 0;
    te[15] = 1;
    return this;
  }
  makeRotationFromQuaternion(q) {
    return this.compose(_zero, q, _one);
  }
  lookAt(eye, target, up) {
    const te = this.elements;
    _z.subVectors(eye, target);
    if (_z.lengthSq() === 0) {
      _z.z = 1;
    }
    _z.normalize();
    _x.crossVectors(up, _z);
    if (_x.lengthSq() === 0) {
      if (Math.abs(up.z) === 1) {
        _z.x += 1e-4;
      } else {
        _z.z += 1e-4;
      }
      _z.normalize();
      _x.crossVectors(up, _z);
    }
    _x.normalize();
    _y.crossVectors(_z, _x);
    te[0] = _x.x;
    te[4] = _y.x;
    te[8] = _z.x;
    te[1] = _x.y;
    te[5] = _y.y;
    te[9] = _z.y;
    te[2] = _x.z;
    te[6] = _y.z;
    te[10] = _z.z;
    return this;
  }
  multiply(m) {
    return this.multiplyMatrices(this, m);
  }
  premultiply(m) {
    return this.multiplyMatrices(m, this);
  }
  multiplyMatrices(a, b) {
    const ae = a.elements;
    const be = b.elements;
    const te = this.elements;
    const a11 = ae[0], a12 = ae[4], a13 = ae[8], a14 = ae[12];
    const a21 = ae[1], a22 = ae[5], a23 = ae[9], a24 = ae[13];
    const a31 = ae[2], a32 = ae[6], a33 = ae[10], a34 = ae[14];
    const a41 = ae[3], a42 = ae[7], a43 = ae[11], a44 = ae[15];
    const b11 = be[0], b12 = be[4], b13 = be[8], b14 = be[12];
    const b21 = be[1], b22 = be[5], b23 = be[9], b24 = be[13];
    const b31 = be[2], b32 = be[6], b33 = be[10], b34 = be[14];
    const b41 = be[3], b42 = be[7], b43 = be[11], b44 = be[15];
    te[0] = a11 * b11 + a12 * b21 + a13 * b31 + a14 * b41;
    te[4] = a11 * b12 + a12 * b22 + a13 * b32 + a14 * b42;
    te[8] = a11 * b13 + a12 * b23 + a13 * b33 + a14 * b43;
    te[12] = a11 * b14 + a12 * b24 + a13 * b34 + a14 * b44;
    te[1] = a21 * b11 + a22 * b21 + a23 * b31 + a24 * b41;
    te[5] = a21 * b12 + a22 * b22 + a23 * b32 + a24 * b42;
    te[9] = a21 * b13 + a22 * b23 + a23 * b33 + a24 * b43;
    te[13] = a21 * b14 + a22 * b24 + a23 * b34 + a24 * b44;
    te[2] = a31 * b11 + a32 * b21 + a33 * b31 + a34 * b41;
    te[6] = a31 * b12 + a32 * b22 + a33 * b32 + a34 * b42;
    te[10] = a31 * b13 + a32 * b23 + a33 * b33 + a34 * b43;
    te[14] = a31 * b14 + a32 * b24 + a33 * b34 + a34 * b44;
    te[3] = a41 * b11 + a42 * b21 + a43 * b31 + a44 * b41;
    te[7] = a41 * b12 + a42 * b22 + a43 * b32 + a44 * b42;
    te[11] = a41 * b13 + a42 * b23 + a43 * b33 + a44 * b43;
    te[15] = a41 * b14 + a42 * b24 + a43 * b34 + a44 * b44;
    return this;
  }
  multiplyScalar(s) {
    const te = this.elements;
    te[0] *= s;
    te[4] *= s;
    te[8] *= s;
    te[12] *= s;
    te[1] *= s;
    te[5] *= s;
    te[9] *= s;
    te[13] *= s;
    te[2] *= s;
    te[6] *= s;
    te[10] *= s;
    te[14] *= s;
    te[3] *= s;
    te[7] *= s;
    te[11] *= s;
    te[15] *= s;
    return this;
  }
  determinant() {
    const te = this.elements;
    const n11 = te[0], n12 = te[4], n13 = te[8], n14 = te[12];
    const n21 = te[1], n22 = te[5], n23 = te[9], n24 = te[13];
    const n31 = te[2], n32 = te[6], n33 = te[10], n34 = te[14];
    const n41 = te[3], n42 = te[7], n43 = te[11], n44 = te[15];
    return n41 * (+n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34) + n42 * (+n11 * n23 * n34 - n11 * n24 * n33 + n14 * n21 * n33 - n13 * n21 * n34 + n13 * n24 * n31 - n14 * n23 * n31) + n43 * (+n11 * n24 * n32 - n11 * n22 * n34 - n14 * n21 * n32 + n12 * n21 * n34 + n14 * n22 * n31 - n12 * n24 * n31) + n44 * (-n13 * n22 * n31 - n11 * n23 * n32 + n11 * n22 * n33 + n13 * n21 * n32 - n12 * n21 * n33 + n12 * n23 * n31);
  }
  transpose() {
    const te = this.elements;
    let tmp2;
    tmp2 = te[1];
    te[1] = te[4];
    te[4] = tmp2;
    tmp2 = te[2];
    te[2] = te[8];
    te[8] = tmp2;
    tmp2 = te[6];
    te[6] = te[9];
    te[9] = tmp2;
    tmp2 = te[3];
    te[3] = te[12];
    te[12] = tmp2;
    tmp2 = te[7];
    te[7] = te[13];
    te[13] = tmp2;
    tmp2 = te[11];
    te[11] = te[14];
    te[14] = tmp2;
    return this;
  }
  setPosition(x, y, z) {
    const te = this.elements;
    if (x.isVector3) {
      te[12] = x.x;
      te[13] = x.y;
      te[14] = x.z;
    } else {
      te[12] = x;
      te[13] = y;
      te[14] = z;
    }
    return this;
  }
  invert() {
    const te = this.elements, n11 = te[0], n21 = te[1], n31 = te[2], n41 = te[3], n12 = te[4], n22 = te[5], n32 = te[6], n42 = te[7], n13 = te[8], n23 = te[9], n33 = te[10], n43 = te[11], n14 = te[12], n24 = te[13], n34 = te[14], n44 = te[15], t11 = n23 * n34 * n42 - n24 * n33 * n42 + n24 * n32 * n43 - n22 * n34 * n43 - n23 * n32 * n44 + n22 * n33 * n44, t12 = n14 * n33 * n42 - n13 * n34 * n42 - n14 * n32 * n43 + n12 * n34 * n43 + n13 * n32 * n44 - n12 * n33 * n44, t13 = n13 * n24 * n42 - n14 * n23 * n42 + n14 * n22 * n43 - n12 * n24 * n43 - n13 * n22 * n44 + n12 * n23 * n44, t14 = n14 * n23 * n32 - n13 * n24 * n32 - n14 * n22 * n33 + n12 * n24 * n33 + n13 * n22 * n34 - n12 * n23 * n34;
    const det = n11 * t11 + n21 * t12 + n31 * t13 + n41 * t14;
    if (det === 0) return this.set(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0);
    const detInv = 1 / det;
    te[0] = t11 * detInv;
    te[1] = (n24 * n33 * n41 - n23 * n34 * n41 - n24 * n31 * n43 + n21 * n34 * n43 + n23 * n31 * n44 - n21 * n33 * n44) * detInv;
    te[2] = (n22 * n34 * n41 - n24 * n32 * n41 + n24 * n31 * n42 - n21 * n34 * n42 - n22 * n31 * n44 + n21 * n32 * n44) * detInv;
    te[3] = (n23 * n32 * n41 - n22 * n33 * n41 - n23 * n31 * n42 + n21 * n33 * n42 + n22 * n31 * n43 - n21 * n32 * n43) * detInv;
    te[4] = t12 * detInv;
    te[5] = (n13 * n34 * n41 - n14 * n33 * n41 + n14 * n31 * n43 - n11 * n34 * n43 - n13 * n31 * n44 + n11 * n33 * n44) * detInv;
    te[6] = (n14 * n32 * n41 - n12 * n34 * n41 - n14 * n31 * n42 + n11 * n34 * n42 + n12 * n31 * n44 - n11 * n32 * n44) * detInv;
    te[7] = (n12 * n33 * n41 - n13 * n32 * n41 + n13 * n31 * n42 - n11 * n33 * n42 - n12 * n31 * n43 + n11 * n32 * n43) * detInv;
    te[8] = t13 * detInv;
    te[9] = (n14 * n23 * n41 - n13 * n24 * n41 - n14 * n21 * n43 + n11 * n24 * n43 + n13 * n21 * n44 - n11 * n23 * n44) * detInv;
    te[10] = (n12 * n24 * n41 - n14 * n22 * n41 + n14 * n21 * n42 - n11 * n24 * n42 - n12 * n21 * n44 + n11 * n22 * n44) * detInv;
    te[11] = (n13 * n22 * n41 - n12 * n23 * n41 - n13 * n21 * n42 + n11 * n23 * n42 + n12 * n21 * n43 - n11 * n22 * n43) * detInv;
    te[12] = t14 * detInv;
    te[13] = (n13 * n24 * n31 - n14 * n23 * n31 + n14 * n21 * n33 - n11 * n24 * n33 - n13 * n21 * n34 + n11 * n23 * n34) * detInv;
    te[14] = (n14 * n22 * n31 - n12 * n24 * n31 - n14 * n21 * n32 + n11 * n24 * n32 + n12 * n21 * n34 - n11 * n22 * n34) * detInv;
    te[15] = (n12 * n23 * n31 - n13 * n22 * n31 + n13 * n21 * n32 - n11 * n23 * n32 - n12 * n21 * n33 + n11 * n22 * n33) * detInv;
    return this;
  }
  scale(v) {
    const te = this.elements;
    const x = v.x, y = v.y, z = v.z;
    te[0] *= x;
    te[4] *= y;
    te[8] *= z;
    te[1] *= x;
    te[5] *= y;
    te[9] *= z;
    te[2] *= x;
    te[6] *= y;
    te[10] *= z;
    te[3] *= x;
    te[7] *= y;
    te[11] *= z;
    return this;
  }
  getMaxScaleOnAxis() {
    const te = this.elements;
    const scaleXSq = te[0] * te[0] + te[1] * te[1] + te[2] * te[2];
    const scaleYSq = te[4] * te[4] + te[5] * te[5] + te[6] * te[6];
    const scaleZSq = te[8] * te[8] + te[9] * te[9] + te[10] * te[10];
    return Math.sqrt(Math.max(scaleXSq, scaleYSq, scaleZSq));
  }
  makeTranslation(x, y, z) {
    if (x.isVector3) {
      this.set(
        1,
        0,
        0,
        x.x,
        0,
        1,
        0,
        x.y,
        0,
        0,
        1,
        x.z,
        0,
        0,
        0,
        1
      );
    } else {
      this.set(
        1,
        0,
        0,
        x,
        0,
        1,
        0,
        y,
        0,
        0,
        1,
        z,
        0,
        0,
        0,
        1
      );
    }
    return this;
  }
  makeRotationX(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(
      1,
      0,
      0,
      0,
      0,
      c,
      -s,
      0,
      0,
      s,
      c,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeRotationY(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(
      c,
      0,
      s,
      0,
      0,
      1,
      0,
      0,
      -s,
      0,
      c,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeRotationZ(theta) {
    const c = Math.cos(theta), s = Math.sin(theta);
    this.set(
      c,
      -s,
      0,
      0,
      s,
      c,
      0,
      0,
      0,
      0,
      1,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeRotationAxis(axis, angle) {
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const t = 1 - c;
    const x = axis.x, y = axis.y, z = axis.z;
    const tx = t * x, ty = t * y;
    this.set(
      tx * x + c,
      tx * y - s * z,
      tx * z + s * y,
      0,
      tx * y + s * z,
      ty * y + c,
      ty * z - s * x,
      0,
      tx * z - s * y,
      ty * z + s * x,
      t * z * z + c,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeScale(x, y, z) {
    this.set(
      x,
      0,
      0,
      0,
      0,
      y,
      0,
      0,
      0,
      0,
      z,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  makeShear(xy, xz, yx, yz, zx, zy) {
    this.set(
      1,
      yx,
      zx,
      0,
      xy,
      1,
      zy,
      0,
      xz,
      yz,
      1,
      0,
      0,
      0,
      0,
      1
    );
    return this;
  }
  compose(position, quaternion, scale) {
    const te = this.elements;
    const x = quaternion._x, y = quaternion._y, z = quaternion._z, w = quaternion._w;
    const x2 = x + x, y2 = y + y, z2 = z + z;
    const xx = x * x2, xy = x * y2, xz = x * z2;
    const yy = y * y2, yz = y * z2, zz = z * z2;
    const wx = w * x2, wy = w * y2, wz = w * z2;
    const sx = scale.x, sy = scale.y, sz = scale.z;
    te[0] = (1 - (yy + zz)) * sx;
    te[1] = (xy + wz) * sx;
    te[2] = (xz - wy) * sx;
    te[3] = 0;
    te[4] = (xy - wz) * sy;
    te[5] = (1 - (xx + zz)) * sy;
    te[6] = (yz + wx) * sy;
    te[7] = 0;
    te[8] = (xz + wy) * sz;
    te[9] = (yz - wx) * sz;
    te[10] = (1 - (xx + yy)) * sz;
    te[11] = 0;
    te[12] = position.x;
    te[13] = position.y;
    te[14] = position.z;
    te[15] = 1;
    return this;
  }
  decompose(position, quaternion, scale) {
    const te = this.elements;
    let sx = _v1$5.set(te[0], te[1], te[2]).length();
    const sy = _v1$5.set(te[4], te[5], te[6]).length();
    const sz = _v1$5.set(te[8], te[9], te[10]).length();
    const det = this.determinant();
    if (det < 0) sx = -sx;
    position.x = te[12];
    position.y = te[13];
    position.z = te[14];
    _m1$4.copy(this);
    const invSX = 1 / sx;
    const invSY = 1 / sy;
    const invSZ = 1 / sz;
    _m1$4.elements[0] *= invSX;
    _m1$4.elements[1] *= invSX;
    _m1$4.elements[2] *= invSX;
    _m1$4.elements[4] *= invSY;
    _m1$4.elements[5] *= invSY;
    _m1$4.elements[6] *= invSY;
    _m1$4.elements[8] *= invSZ;
    _m1$4.elements[9] *= invSZ;
    _m1$4.elements[10] *= invSZ;
    quaternion.setFromRotationMatrix(_m1$4);
    scale.x = sx;
    scale.y = sy;
    scale.z = sz;
    return this;
  }
  makePerspective(left, right, top, bottom, near, far, coordinateSystem = WebGLCoordinateSystem) {
    const te = this.elements;
    const x = 2 * near / (right - left);
    const y = 2 * near / (top - bottom);
    const a = (right + left) / (right - left);
    const b = (top + bottom) / (top - bottom);
    let c, d;
    if (coordinateSystem === WebGLCoordinateSystem) {
      c = -(far + near) / (far - near);
      d = -2 * far * near / (far - near);
    } else if (coordinateSystem === WebGPUCoordinateSystem) {
      c = -far / (far - near);
      d = -far * near / (far - near);
    } else {
      throw new Error("THREE.Matrix4.makePerspective(): Invalid coordinate system: " + coordinateSystem);
    }
    te[0] = x;
    te[4] = 0;
    te[8] = a;
    te[12] = 0;
    te[1] = 0;
    te[5] = y;
    te[9] = b;
    te[13] = 0;
    te[2] = 0;
    te[6] = 0;
    te[10] = c;
    te[14] = d;
    te[3] = 0;
    te[7] = 0;
    te[11] = -1;
    te[15] = 0;
    return this;
  }
  makeOrthographic(left, right, top, bottom, near, far, coordinateSystem = WebGLCoordinateSystem) {
    const te = this.elements;
    const w = 1 / (right - left);
    const h = 1 / (top - bottom);
    const p = 1 / (far - near);
    const x = (right + left) * w;
    const y = (top + bottom) * h;
    let z, zInv;
    if (coordinateSystem === WebGLCoordinateSystem) {
      z = (far + near) * p;
      zInv = -2 * p;
    } else if (coordinateSystem === WebGPUCoordinateSystem) {
      z = near * p;
      zInv = -1 * p;
    } else {
      throw new Error("THREE.Matrix4.makeOrthographic(): Invalid coordinate system: " + coordinateSystem);
    }
    te[0] = 2 * w;
    te[4] = 0;
    te[8] = 0;
    te[12] = -x;
    te[1] = 0;
    te[5] = 2 * h;
    te[9] = 0;
    te[13] = -y;
    te[2] = 0;
    te[6] = 0;
    te[10] = zInv;
    te[14] = -z;
    te[3] = 0;
    te[7] = 0;
    te[11] = 0;
    te[15] = 1;
    return this;
  }
  equals(matrix) {
    const te = this.elements;
    const me = matrix.elements;
    for (let i = 0; i < 16; i++) {
      if (te[i] !== me[i]) return false;
    }
    return true;
  }
  fromArray(array, offset = 0) {
    for (let i = 0; i < 16; i++) {
      this.elements[i] = array[i + offset];
    }
    return this;
  }
  toArray(array = [], offset = 0) {
    const te = this.elements;
    array[offset] = te[0];
    array[offset + 1] = te[1];
    array[offset + 2] = te[2];
    array[offset + 3] = te[3];
    array[offset + 4] = te[4];
    array[offset + 5] = te[5];
    array[offset + 6] = te[6];
    array[offset + 7] = te[7];
    array[offset + 8] = te[8];
    array[offset + 9] = te[9];
    array[offset + 10] = te[10];
    array[offset + 11] = te[11];
    array[offset + 12] = te[12];
    array[offset + 13] = te[13];
    array[offset + 14] = te[14];
    array[offset + 15] = te[15];
    return array;
  }
};
var _v1$5 = /* @__PURE__ */ new Vector3();
var _m1$4 = /* @__PURE__ */ new Matrix4();
var _zero = /* @__PURE__ */ new Vector3(0, 0, 0);
var _one = /* @__PURE__ */ new Vector3(1, 1, 1);
var _x = /* @__PURE__ */ new Vector3();
var _y = /* @__PURE__ */ new Vector3();
var _z = /* @__PURE__ */ new Vector3();
var _matrix$2 = /* @__PURE__ */ new Matrix4();
var _quaternion$3 = /* @__PURE__ */ new Quaternion();
var Euler = class _Euler {
  constructor(x = 0, y = 0, z = 0, order = _Euler.DEFAULT_ORDER) {
    this.isEuler = true;
    this._x = x;
    this._y = y;
    this._z = z;
    this._order = order;
  }
  get x() {
    return this._x;
  }
  set x(value) {
    this._x = value;
    this._onChangeCallback();
  }
  get y() {
    return this._y;
  }
  set y(value) {
    this._y = value;
    this._onChangeCallback();
  }
  get z() {
    return this._z;
  }
  set z(value) {
    this._z = value;
    this._onChangeCallback();
  }
  get order() {
    return this._order;
  }
  set order(value) {
    this._order = value;
    this._onChangeCallback();
  }
  set(x, y, z, order = this._order) {
    this._x = x;
    this._y = y;
    this._z = z;
    this._order = order;
    this._onChangeCallback();
    return this;
  }
  clone() {
    return new this.constructor(this._x, this._y, this._z, this._order);
  }
  copy(euler) {
    this._x = euler._x;
    this._y = euler._y;
    this._z = euler._z;
    this._order = euler._order;
    this._onChangeCallback();
    return this;
  }
  setFromRotationMatrix(m, order = this._order, update = true) {
    const te = m.elements;
    const m11 = te[0], m12 = te[4], m13 = te[8];
    const m21 = te[1], m22 = te[5], m23 = te[9];
    const m31 = te[2], m32 = te[6], m33 = te[10];
    switch (order) {
      case "XYZ":
        this._y = Math.asin(clamp(m13, -1, 1));
        if (Math.abs(m13) < 0.9999999) {
          this._x = Math.atan2(-m23, m33);
          this._z = Math.atan2(-m12, m11);
        } else {
          this._x = Math.atan2(m32, m22);
          this._z = 0;
        }
        break;
      case "YXZ":
        this._x = Math.asin(-clamp(m23, -1, 1));
        if (Math.abs(m23) < 0.9999999) {
          this._y = Math.atan2(m13, m33);
          this._z = Math.atan2(m21, m22);
        } else {
          this._y = Math.atan2(-m31, m11);
          this._z = 0;
        }
        break;
      case "ZXY":
        this._x = Math.asin(clamp(m32, -1, 1));
        if (Math.abs(m32) < 0.9999999) {
          this._y = Math.atan2(-m31, m33);
          this._z = Math.atan2(-m12, m22);
        } else {
          this._y = 0;
          this._z = Math.atan2(m21, m11);
        }
        break;
      case "ZYX":
        this._y = Math.asin(-clamp(m31, -1, 1));
        if (Math.abs(m31) < 0.9999999) {
          this._x = Math.atan2(m32, m33);
          this._z = Math.atan2(m21, m11);
        } else {
          this._x = 0;
          this._z = Math.atan2(-m12, m22);
        }
        break;
      case "YZX":
        this._z = Math.asin(clamp(m21, -1, 1));
        if (Math.abs(m21) < 0.9999999) {
          this._x = Math.atan2(-m23, m22);
          this._y = Math.atan2(-m31, m11);
        } else {
          this._x = 0;
          this._y = Math.atan2(m13, m33);
        }
        break;
      case "XZY":
        this._z = Math.asin(-clamp(m12, -1, 1));
        if (Math.abs(m12) < 0.9999999) {
          this._x = Math.atan2(m32, m22);
          this._y = Math.atan2(m13, m11);
        } else {
          this._x = Math.atan2(-m23, m33);
          this._y = 0;
        }
        break;
      default:
        console.warn("THREE.Euler: .setFromRotationMatrix() encountered an unknown order: " + order);
    }
    this._order = order;
    if (update === true) this._onChangeCallback();
    return this;
  }
  setFromQuaternion(q, order, update) {
    _matrix$2.makeRotationFromQuaternion(q);
    return this.setFromRotationMatrix(_matrix$2, order, update);
  }
  setFromVector3(v, order = this._order) {
    return this.set(v.x, v.y, v.z, order);
  }
  reorder(newOrder) {
    _quaternion$3.setFromEuler(this);
    return this.setFromQuaternion(_quaternion$3, newOrder);
  }
  equals(euler) {
    return euler._x === this._x && euler._y === this._y && euler._z === this._z && euler._order === this._order;
  }
  fromArray(array) {
    this._x = array[0];
    this._y = array[1];
    this._z = array[2];
    if (array[3] !== void 0) this._order = array[3];
    this._onChangeCallback();
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this._x;
    array[offset + 1] = this._y;
    array[offset + 2] = this._z;
    array[offset + 3] = this._order;
    return array;
  }
  _onChange(callback) {
    this._onChangeCallback = callback;
    return this;
  }
  _onChangeCallback() {
  }
  *[Symbol.iterator]() {
    yield this._x;
    yield this._y;
    yield this._z;
    yield this._order;
  }
};
Euler.DEFAULT_ORDER = "XYZ";
var Layers = class {
  constructor() {
    this.mask = 1 | 0;
  }
  set(channel) {
    this.mask = (1 << channel | 0) >>> 0;
  }
  enable(channel) {
    this.mask |= 1 << channel | 0;
  }
  enableAll() {
    this.mask = 4294967295 | 0;
  }
  toggle(channel) {
    this.mask ^= 1 << channel | 0;
  }
  disable(channel) {
    this.mask &= ~(1 << channel | 0);
  }
  disableAll() {
    this.mask = 0;
  }
  test(layers) {
    return (this.mask & layers.mask) !== 0;
  }
  isEnabled(channel) {
    return (this.mask & (1 << channel | 0)) !== 0;
  }
};
var _object3DId = 0;
var _v1$4 = /* @__PURE__ */ new Vector3();
var _q1 = /* @__PURE__ */ new Quaternion();
var _m1$3 = /* @__PURE__ */ new Matrix4();
var _target = /* @__PURE__ */ new Vector3();
var _position$3 = /* @__PURE__ */ new Vector3();
var _scale$2 = /* @__PURE__ */ new Vector3();
var _quaternion$2 = /* @__PURE__ */ new Quaternion();
var _xAxis = /* @__PURE__ */ new Vector3(1, 0, 0);
var _yAxis = /* @__PURE__ */ new Vector3(0, 1, 0);
var _zAxis = /* @__PURE__ */ new Vector3(0, 0, 1);
var _addedEvent = { type: "added" };
var _removedEvent = { type: "removed" };
var _childaddedEvent = { type: "childadded", child: null };
var _childremovedEvent = { type: "childremoved", child: null };
var Object3D = class _Object3D extends EventDispatcher {
  constructor() {
    super();
    this.isObject3D = true;
    Object.defineProperty(this, "id", { value: _object3DId++ });
    this.uuid = generateUUID();
    this.name = "";
    this.type = "Object3D";
    this.parent = null;
    this.children = [];
    this.up = _Object3D.DEFAULT_UP.clone();
    const position = new Vector3();
    const rotation = new Euler();
    const quaternion = new Quaternion();
    const scale = new Vector3(1, 1, 1);
    function onRotationChange() {
      quaternion.setFromEuler(rotation, false);
    }
    function onQuaternionChange() {
      rotation.setFromQuaternion(quaternion, void 0, false);
    }
    rotation._onChange(onRotationChange);
    quaternion._onChange(onQuaternionChange);
    Object.defineProperties(this, {
      position: {
        configurable: true,
        enumerable: true,
        value: position
      },
      rotation: {
        configurable: true,
        enumerable: true,
        value: rotation
      },
      quaternion: {
        configurable: true,
        enumerable: true,
        value: quaternion
      },
      scale: {
        configurable: true,
        enumerable: true,
        value: scale
      },
      modelViewMatrix: {
        value: new Matrix4()
      },
      normalMatrix: {
        value: new Matrix3()
      }
    });
    this.matrix = new Matrix4();
    this.matrixWorld = new Matrix4();
    this.matrixAutoUpdate = _Object3D.DEFAULT_MATRIX_AUTO_UPDATE;
    this.matrixWorldAutoUpdate = _Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE;
    this.matrixWorldNeedsUpdate = false;
    this.layers = new Layers();
    this.visible = true;
    this.castShadow = false;
    this.receiveShadow = false;
    this.frustumCulled = true;
    this.renderOrder = 0;
    this.animations = [];
    this.userData = {};
  }
  onBeforeShadow() {
  }
  onAfterShadow() {
  }
  onBeforeRender() {
  }
  onAfterRender() {
  }
  applyMatrix4(matrix) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    this.matrix.premultiply(matrix);
    this.matrix.decompose(this.position, this.quaternion, this.scale);
  }
  applyQuaternion(q) {
    this.quaternion.premultiply(q);
    return this;
  }
  setRotationFromAxisAngle(axis, angle) {
    this.quaternion.setFromAxisAngle(axis, angle);
  }
  setRotationFromEuler(euler) {
    this.quaternion.setFromEuler(euler, true);
  }
  setRotationFromMatrix(m) {
    this.quaternion.setFromRotationMatrix(m);
  }
  setRotationFromQuaternion(q) {
    this.quaternion.copy(q);
  }
  rotateOnAxis(axis, angle) {
    _q1.setFromAxisAngle(axis, angle);
    this.quaternion.multiply(_q1);
    return this;
  }
  rotateOnWorldAxis(axis, angle) {
    _q1.setFromAxisAngle(axis, angle);
    this.quaternion.premultiply(_q1);
    return this;
  }
  rotateX(angle) {
    return this.rotateOnAxis(_xAxis, angle);
  }
  rotateY(angle) {
    return this.rotateOnAxis(_yAxis, angle);
  }
  rotateZ(angle) {
    return this.rotateOnAxis(_zAxis, angle);
  }
  translateOnAxis(axis, distance) {
    _v1$4.copy(axis).applyQuaternion(this.quaternion);
    this.position.add(_v1$4.multiplyScalar(distance));
    return this;
  }
  translateX(distance) {
    return this.translateOnAxis(_xAxis, distance);
  }
  translateY(distance) {
    return this.translateOnAxis(_yAxis, distance);
  }
  translateZ(distance) {
    return this.translateOnAxis(_zAxis, distance);
  }
  localToWorld(vector) {
    this.updateWorldMatrix(true, false);
    return vector.applyMatrix4(this.matrixWorld);
  }
  worldToLocal(vector) {
    this.updateWorldMatrix(true, false);
    return vector.applyMatrix4(_m1$3.copy(this.matrixWorld).invert());
  }
  lookAt(x, y, z) {
    if (x.isVector3) {
      _target.copy(x);
    } else {
      _target.set(x, y, z);
    }
    const parent = this.parent;
    this.updateWorldMatrix(true, false);
    _position$3.setFromMatrixPosition(this.matrixWorld);
    if (this.isCamera || this.isLight) {
      _m1$3.lookAt(_position$3, _target, this.up);
    } else {
      _m1$3.lookAt(_target, _position$3, this.up);
    }
    this.quaternion.setFromRotationMatrix(_m1$3);
    if (parent) {
      _m1$3.extractRotation(parent.matrixWorld);
      _q1.setFromRotationMatrix(_m1$3);
      this.quaternion.premultiply(_q1.invert());
    }
  }
  add(object) {
    if (arguments.length > 1) {
      for (let i = 0; i < arguments.length; i++) {
        this.add(arguments[i]);
      }
      return this;
    }
    if (object === this) {
      console.error("THREE.Object3D.add: object can't be added as a child of itself.", object);
      return this;
    }
    if (object && object.isObject3D) {
      object.removeFromParent();
      object.parent = this;
      this.children.push(object);
      object.dispatchEvent(_addedEvent);
      _childaddedEvent.child = object;
      this.dispatchEvent(_childaddedEvent);
      _childaddedEvent.child = null;
    } else {
      console.error("THREE.Object3D.add: object not an instance of THREE.Object3D.", object);
    }
    return this;
  }
  remove(object) {
    if (arguments.length > 1) {
      for (let i = 0; i < arguments.length; i++) {
        this.remove(arguments[i]);
      }
      return this;
    }
    const index = this.children.indexOf(object);
    if (index !== -1) {
      object.parent = null;
      this.children.splice(index, 1);
      object.dispatchEvent(_removedEvent);
      _childremovedEvent.child = object;
      this.dispatchEvent(_childremovedEvent);
      _childremovedEvent.child = null;
    }
    return this;
  }
  removeFromParent() {
    const parent = this.parent;
    if (parent !== null) {
      parent.remove(this);
    }
    return this;
  }
  clear() {
    return this.remove(...this.children);
  }
  attach(object) {
    this.updateWorldMatrix(true, false);
    _m1$3.copy(this.matrixWorld).invert();
    if (object.parent !== null) {
      object.parent.updateWorldMatrix(true, false);
      _m1$3.multiply(object.parent.matrixWorld);
    }
    object.applyMatrix4(_m1$3);
    object.removeFromParent();
    object.parent = this;
    this.children.push(object);
    object.updateWorldMatrix(false, true);
    object.dispatchEvent(_addedEvent);
    _childaddedEvent.child = object;
    this.dispatchEvent(_childaddedEvent);
    _childaddedEvent.child = null;
    return this;
  }
  getObjectById(id) {
    return this.getObjectByProperty("id", id);
  }
  getObjectByName(name) {
    return this.getObjectByProperty("name", name);
  }
  getObjectByProperty(name, value) {
    if (this[name] === value) return this;
    for (let i = 0, l = this.children.length; i < l; i++) {
      const child = this.children[i];
      const object = child.getObjectByProperty(name, value);
      if (object !== void 0) {
        return object;
      }
    }
    return void 0;
  }
  getObjectsByProperty(name, value, result = []) {
    if (this[name] === value) result.push(this);
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) {
      children[i].getObjectsByProperty(name, value, result);
    }
    return result;
  }
  getWorldPosition(target) {
    this.updateWorldMatrix(true, false);
    return target.setFromMatrixPosition(this.matrixWorld);
  }
  getWorldQuaternion(target) {
    this.updateWorldMatrix(true, false);
    this.matrixWorld.decompose(_position$3, target, _scale$2);
    return target;
  }
  getWorldScale(target) {
    this.updateWorldMatrix(true, false);
    this.matrixWorld.decompose(_position$3, _quaternion$2, target);
    return target;
  }
  getWorldDirection(target) {
    this.updateWorldMatrix(true, false);
    const e = this.matrixWorld.elements;
    return target.set(e[8], e[9], e[10]).normalize();
  }
  raycast() {
  }
  traverse(callback) {
    callback(this);
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) {
      children[i].traverse(callback);
    }
  }
  traverseVisible(callback) {
    if (this.visible === false) return;
    callback(this);
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) {
      children[i].traverseVisible(callback);
    }
  }
  traverseAncestors(callback) {
    const parent = this.parent;
    if (parent !== null) {
      callback(parent);
      parent.traverseAncestors(callback);
    }
  }
  updateMatrix() {
    this.matrix.compose(this.position, this.quaternion, this.scale);
    this.matrixWorldNeedsUpdate = true;
  }
  updateMatrixWorld(force) {
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldNeedsUpdate || force) {
      if (this.matrixWorldAutoUpdate === true) {
        if (this.parent === null) {
          this.matrixWorld.copy(this.matrix);
        } else {
          this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
        }
      }
      this.matrixWorldNeedsUpdate = false;
      force = true;
    }
    const children = this.children;
    for (let i = 0, l = children.length; i < l; i++) {
      const child = children[i];
      child.updateMatrixWorld(force);
    }
  }
  updateWorldMatrix(updateParents, updateChildren) {
    const parent = this.parent;
    if (updateParents === true && parent !== null) {
      parent.updateWorldMatrix(true, false);
    }
    if (this.matrixAutoUpdate) this.updateMatrix();
    if (this.matrixWorldAutoUpdate === true) {
      if (this.parent === null) {
        this.matrixWorld.copy(this.matrix);
      } else {
        this.matrixWorld.multiplyMatrices(this.parent.matrixWorld, this.matrix);
      }
    }
    if (updateChildren === true) {
      const children = this.children;
      for (let i = 0, l = children.length; i < l; i++) {
        const child = children[i];
        child.updateWorldMatrix(false, true);
      }
    }
  }
  toJSON(meta) {
    const isRootObject = meta === void 0 || typeof meta === "string";
    const output = {};
    if (isRootObject) {
      meta = {
        geometries: {},
        materials: {},
        textures: {},
        images: {},
        shapes: {},
        skeletons: {},
        animations: {},
        nodes: {}
      };
      output.metadata = {
        version: 4.6,
        type: "Object",
        generator: "Object3D.toJSON"
      };
    }
    const object = {};
    object.uuid = this.uuid;
    object.type = this.type;
    if (this.name !== "") object.name = this.name;
    if (this.castShadow === true) object.castShadow = true;
    if (this.receiveShadow === true) object.receiveShadow = true;
    if (this.visible === false) object.visible = false;
    if (this.frustumCulled === false) object.frustumCulled = false;
    if (this.renderOrder !== 0) object.renderOrder = this.renderOrder;
    if (Object.keys(this.userData).length > 0) object.userData = this.userData;
    object.layers = this.layers.mask;
    object.matrix = this.matrix.toArray();
    object.up = this.up.toArray();
    if (this.matrixAutoUpdate === false) object.matrixAutoUpdate = false;
    if (this.isInstancedMesh) {
      object.type = "InstancedMesh";
      object.count = this.count;
      object.instanceMatrix = this.instanceMatrix.toJSON();
      if (this.instanceColor !== null) object.instanceColor = this.instanceColor.toJSON();
    }
    if (this.isBatchedMesh) {
      object.type = "BatchedMesh";
      object.perObjectFrustumCulled = this.perObjectFrustumCulled;
      object.sortObjects = this.sortObjects;
      object.drawRanges = this._drawRanges;
      object.reservedRanges = this._reservedRanges;
      object.visibility = this._visibility;
      object.active = this._active;
      object.bounds = this._bounds.map((bound) => ({
        boxInitialized: bound.boxInitialized,
        boxMin: bound.box.min.toArray(),
        boxMax: bound.box.max.toArray(),
        sphereInitialized: bound.sphereInitialized,
        sphereRadius: bound.sphere.radius,
        sphereCenter: bound.sphere.center.toArray()
      }));
      object.maxInstanceCount = this._maxInstanceCount;
      object.maxVertexCount = this._maxVertexCount;
      object.maxIndexCount = this._maxIndexCount;
      object.geometryInitialized = this._geometryInitialized;
      object.geometryCount = this._geometryCount;
      object.matricesTexture = this._matricesTexture.toJSON(meta);
      if (this._colorsTexture !== null) object.colorsTexture = this._colorsTexture.toJSON(meta);
      if (this.boundingSphere !== null) {
        object.boundingSphere = {
          center: object.boundingSphere.center.toArray(),
          radius: object.boundingSphere.radius
        };
      }
      if (this.boundingBox !== null) {
        object.boundingBox = {
          min: object.boundingBox.min.toArray(),
          max: object.boundingBox.max.toArray()
        };
      }
    }
    function serialize(library, element) {
      if (library[element.uuid] === void 0) {
        library[element.uuid] = element.toJSON(meta);
      }
      return element.uuid;
    }
    if (this.isScene) {
      if (this.background) {
        if (this.background.isColor) {
          object.background = this.background.toJSON();
        } else if (this.background.isTexture) {
          object.background = this.background.toJSON(meta).uuid;
        }
      }
      if (this.environment && this.environment.isTexture && this.environment.isRenderTargetTexture !== true) {
        object.environment = this.environment.toJSON(meta).uuid;
      }
    } else if (this.isMesh || this.isLine || this.isPoints) {
      object.geometry = serialize(meta.geometries, this.geometry);
      const parameters = this.geometry.parameters;
      if (parameters !== void 0 && parameters.shapes !== void 0) {
        const shapes = parameters.shapes;
        if (Array.isArray(shapes)) {
          for (let i = 0, l = shapes.length; i < l; i++) {
            const shape = shapes[i];
            serialize(meta.shapes, shape);
          }
        } else {
          serialize(meta.shapes, shapes);
        }
      }
    }
    if (this.isSkinnedMesh) {
      object.bindMode = this.bindMode;
      object.bindMatrix = this.bindMatrix.toArray();
      if (this.skeleton !== void 0) {
        serialize(meta.skeletons, this.skeleton);
        object.skeleton = this.skeleton.uuid;
      }
    }
    if (this.material !== void 0) {
      if (Array.isArray(this.material)) {
        const uuids = [];
        for (let i = 0, l = this.material.length; i < l; i++) {
          uuids.push(serialize(meta.materials, this.material[i]));
        }
        object.material = uuids;
      } else {
        object.material = serialize(meta.materials, this.material);
      }
    }
    if (this.children.length > 0) {
      object.children = [];
      for (let i = 0; i < this.children.length; i++) {
        object.children.push(this.children[i].toJSON(meta).object);
      }
    }
    if (this.animations.length > 0) {
      object.animations = [];
      for (let i = 0; i < this.animations.length; i++) {
        const animation = this.animations[i];
        object.animations.push(serialize(meta.animations, animation));
      }
    }
    if (isRootObject) {
      const geometries = extractFromCache(meta.geometries);
      const materials = extractFromCache(meta.materials);
      const textures = extractFromCache(meta.textures);
      const images = extractFromCache(meta.images);
      const shapes = extractFromCache(meta.shapes);
      const skeletons = extractFromCache(meta.skeletons);
      const animations = extractFromCache(meta.animations);
      const nodes = extractFromCache(meta.nodes);
      if (geometries.length > 0) output.geometries = geometries;
      if (materials.length > 0) output.materials = materials;
      if (textures.length > 0) output.textures = textures;
      if (images.length > 0) output.images = images;
      if (shapes.length > 0) output.shapes = shapes;
      if (skeletons.length > 0) output.skeletons = skeletons;
      if (animations.length > 0) output.animations = animations;
      if (nodes.length > 0) output.nodes = nodes;
    }
    output.object = object;
    return output;
    function extractFromCache(cache) {
      const values = [];
      for (const key in cache) {
        const data2 = cache[key];
        delete data2.metadata;
        values.push(data2);
      }
      return values;
    }
  }
  clone(recursive) {
    return new this.constructor().copy(this, recursive);
  }
  copy(source, recursive = true) {
    this.name = source.name;
    this.up.copy(source.up);
    this.position.copy(source.position);
    this.rotation.order = source.rotation.order;
    this.quaternion.copy(source.quaternion);
    this.scale.copy(source.scale);
    this.matrix.copy(source.matrix);
    this.matrixWorld.copy(source.matrixWorld);
    this.matrixAutoUpdate = source.matrixAutoUpdate;
    this.matrixWorldAutoUpdate = source.matrixWorldAutoUpdate;
    this.matrixWorldNeedsUpdate = source.matrixWorldNeedsUpdate;
    this.layers.mask = source.layers.mask;
    this.visible = source.visible;
    this.castShadow = source.castShadow;
    this.receiveShadow = source.receiveShadow;
    this.frustumCulled = source.frustumCulled;
    this.renderOrder = source.renderOrder;
    this.animations = source.animations.slice();
    this.userData = JSON.parse(JSON.stringify(source.userData));
    if (recursive === true) {
      for (let i = 0; i < source.children.length; i++) {
        const child = source.children[i];
        this.add(child.clone());
      }
    }
    return this;
  }
};
Object3D.DEFAULT_UP = /* @__PURE__ */ new Vector3(0, 1, 0);
Object3D.DEFAULT_MATRIX_AUTO_UPDATE = true;
Object3D.DEFAULT_MATRIX_WORLD_AUTO_UPDATE = true;
var _v0$2 = /* @__PURE__ */ new Vector3();
var _v1$3 = /* @__PURE__ */ new Vector3();
var _v2$2 = /* @__PURE__ */ new Vector3();
var _v3$2 = /* @__PURE__ */ new Vector3();
var _vab = /* @__PURE__ */ new Vector3();
var _vac = /* @__PURE__ */ new Vector3();
var _vbc = /* @__PURE__ */ new Vector3();
var _vap = /* @__PURE__ */ new Vector3();
var _vbp = /* @__PURE__ */ new Vector3();
var _vcp = /* @__PURE__ */ new Vector3();
var _v40 = /* @__PURE__ */ new Vector4();
var _v41 = /* @__PURE__ */ new Vector4();
var _v42 = /* @__PURE__ */ new Vector4();
var Triangle = class _Triangle {
  constructor(a = new Vector3(), b = new Vector3(), c = new Vector3()) {
    this.a = a;
    this.b = b;
    this.c = c;
  }
  static getNormal(a, b, c, target) {
    target.subVectors(c, b);
    _v0$2.subVectors(a, b);
    target.cross(_v0$2);
    const targetLengthSq = target.lengthSq();
    if (targetLengthSq > 0) {
      return target.multiplyScalar(1 / Math.sqrt(targetLengthSq));
    }
    return target.set(0, 0, 0);
  }
  // static/instance method to calculate barycentric coordinates
  // based on: http://www.blackpawn.com/texts/pointinpoly/default.html
  static getBarycoord(point, a, b, c, target) {
    _v0$2.subVectors(c, a);
    _v1$3.subVectors(b, a);
    _v2$2.subVectors(point, a);
    const dot00 = _v0$2.dot(_v0$2);
    const dot01 = _v0$2.dot(_v1$3);
    const dot02 = _v0$2.dot(_v2$2);
    const dot11 = _v1$3.dot(_v1$3);
    const dot12 = _v1$3.dot(_v2$2);
    const denom = dot00 * dot11 - dot01 * dot01;
    if (denom === 0) {
      target.set(0, 0, 0);
      return null;
    }
    const invDenom = 1 / denom;
    const u = (dot11 * dot02 - dot01 * dot12) * invDenom;
    const v = (dot00 * dot12 - dot01 * dot02) * invDenom;
    return target.set(1 - u - v, v, u);
  }
  static containsPoint(point, a, b, c) {
    if (this.getBarycoord(point, a, b, c, _v3$2) === null) {
      return false;
    }
    return _v3$2.x >= 0 && _v3$2.y >= 0 && _v3$2.x + _v3$2.y <= 1;
  }
  static getInterpolation(point, p1, p2, p3, v1, v2, v3, target) {
    if (this.getBarycoord(point, p1, p2, p3, _v3$2) === null) {
      target.x = 0;
      target.y = 0;
      if ("z" in target) target.z = 0;
      if ("w" in target) target.w = 0;
      return null;
    }
    target.setScalar(0);
    target.addScaledVector(v1, _v3$2.x);
    target.addScaledVector(v2, _v3$2.y);
    target.addScaledVector(v3, _v3$2.z);
    return target;
  }
  static getInterpolatedAttribute(attr, i1, i2, i3, barycoord, target) {
    _v40.setScalar(0);
    _v41.setScalar(0);
    _v42.setScalar(0);
    _v40.fromBufferAttribute(attr, i1);
    _v41.fromBufferAttribute(attr, i2);
    _v42.fromBufferAttribute(attr, i3);
    target.setScalar(0);
    target.addScaledVector(_v40, barycoord.x);
    target.addScaledVector(_v41, barycoord.y);
    target.addScaledVector(_v42, barycoord.z);
    return target;
  }
  static isFrontFacing(a, b, c, direction) {
    _v0$2.subVectors(c, b);
    _v1$3.subVectors(a, b);
    return _v0$2.cross(_v1$3).dot(direction) < 0 ? true : false;
  }
  set(a, b, c) {
    this.a.copy(a);
    this.b.copy(b);
    this.c.copy(c);
    return this;
  }
  setFromPointsAndIndices(points, i0, i1, i2) {
    this.a.copy(points[i0]);
    this.b.copy(points[i1]);
    this.c.copy(points[i2]);
    return this;
  }
  setFromAttributeAndIndices(attribute, i0, i1, i2) {
    this.a.fromBufferAttribute(attribute, i0);
    this.b.fromBufferAttribute(attribute, i1);
    this.c.fromBufferAttribute(attribute, i2);
    return this;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(triangle) {
    this.a.copy(triangle.a);
    this.b.copy(triangle.b);
    this.c.copy(triangle.c);
    return this;
  }
  getArea() {
    _v0$2.subVectors(this.c, this.b);
    _v1$3.subVectors(this.a, this.b);
    return _v0$2.cross(_v1$3).length() * 0.5;
  }
  getMidpoint(target) {
    return target.addVectors(this.a, this.b).add(this.c).multiplyScalar(1 / 3);
  }
  getNormal(target) {
    return _Triangle.getNormal(this.a, this.b, this.c, target);
  }
  getPlane(target) {
    return target.setFromCoplanarPoints(this.a, this.b, this.c);
  }
  getBarycoord(point, target) {
    return _Triangle.getBarycoord(point, this.a, this.b, this.c, target);
  }
  getInterpolation(point, v1, v2, v3, target) {
    return _Triangle.getInterpolation(point, this.a, this.b, this.c, v1, v2, v3, target);
  }
  containsPoint(point) {
    return _Triangle.containsPoint(point, this.a, this.b, this.c);
  }
  isFrontFacing(direction) {
    return _Triangle.isFrontFacing(this.a, this.b, this.c, direction);
  }
  intersectsBox(box) {
    return box.intersectsTriangle(this);
  }
  closestPointToPoint(p, target) {
    const a = this.a, b = this.b, c = this.c;
    let v, w;
    _vab.subVectors(b, a);
    _vac.subVectors(c, a);
    _vap.subVectors(p, a);
    const d1 = _vab.dot(_vap);
    const d2 = _vac.dot(_vap);
    if (d1 <= 0 && d2 <= 0) {
      return target.copy(a);
    }
    _vbp.subVectors(p, b);
    const d3 = _vab.dot(_vbp);
    const d4 = _vac.dot(_vbp);
    if (d3 >= 0 && d4 <= d3) {
      return target.copy(b);
    }
    const vc = d1 * d4 - d3 * d2;
    if (vc <= 0 && d1 >= 0 && d3 <= 0) {
      v = d1 / (d1 - d3);
      return target.copy(a).addScaledVector(_vab, v);
    }
    _vcp.subVectors(p, c);
    const d5 = _vab.dot(_vcp);
    const d6 = _vac.dot(_vcp);
    if (d6 >= 0 && d5 <= d6) {
      return target.copy(c);
    }
    const vb = d5 * d2 - d1 * d6;
    if (vb <= 0 && d2 >= 0 && d6 <= 0) {
      w = d2 / (d2 - d6);
      return target.copy(a).addScaledVector(_vac, w);
    }
    const va = d3 * d6 - d5 * d4;
    if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
      _vbc.subVectors(c, b);
      w = (d4 - d3) / (d4 - d3 + (d5 - d6));
      return target.copy(b).addScaledVector(_vbc, w);
    }
    const denom = 1 / (va + vb + vc);
    v = vb * denom;
    w = vc * denom;
    return target.copy(a).addScaledVector(_vab, v).addScaledVector(_vac, w);
  }
  equals(triangle) {
    return triangle.a.equals(this.a) && triangle.b.equals(this.b) && triangle.c.equals(this.c);
  }
};
var _colorKeywords = {
  "aliceblue": 15792383,
  "antiquewhite": 16444375,
  "aqua": 65535,
  "aquamarine": 8388564,
  "azure": 15794175,
  "beige": 16119260,
  "bisque": 16770244,
  "black": 0,
  "blanchedalmond": 16772045,
  "blue": 255,
  "blueviolet": 9055202,
  "brown": 10824234,
  "burlywood": 14596231,
  "cadetblue": 6266528,
  "chartreuse": 8388352,
  "chocolate": 13789470,
  "coral": 16744272,
  "cornflowerblue": 6591981,
  "cornsilk": 16775388,
  "crimson": 14423100,
  "cyan": 65535,
  "darkblue": 139,
  "darkcyan": 35723,
  "darkgoldenrod": 12092939,
  "darkgray": 11119017,
  "darkgreen": 25600,
  "darkgrey": 11119017,
  "darkkhaki": 12433259,
  "darkmagenta": 9109643,
  "darkolivegreen": 5597999,
  "darkorange": 16747520,
  "darkorchid": 10040012,
  "darkred": 9109504,
  "darksalmon": 15308410,
  "darkseagreen": 9419919,
  "darkslateblue": 4734347,
  "darkslategray": 3100495,
  "darkslategrey": 3100495,
  "darkturquoise": 52945,
  "darkviolet": 9699539,
  "deeppink": 16716947,
  "deepskyblue": 49151,
  "dimgray": 6908265,
  "dimgrey": 6908265,
  "dodgerblue": 2003199,
  "firebrick": 11674146,
  "floralwhite": 16775920,
  "forestgreen": 2263842,
  "fuchsia": 16711935,
  "gainsboro": 14474460,
  "ghostwhite": 16316671,
  "gold": 16766720,
  "goldenrod": 14329120,
  "gray": 8421504,
  "green": 32768,
  "greenyellow": 11403055,
  "grey": 8421504,
  "honeydew": 15794160,
  "hotpink": 16738740,
  "indianred": 13458524,
  "indigo": 4915330,
  "ivory": 16777200,
  "khaki": 15787660,
  "lavender": 15132410,
  "lavenderblush": 16773365,
  "lawngreen": 8190976,
  "lemonchiffon": 16775885,
  "lightblue": 11393254,
  "lightcoral": 15761536,
  "lightcyan": 14745599,
  "lightgoldenrodyellow": 16448210,
  "lightgray": 13882323,
  "lightgreen": 9498256,
  "lightgrey": 13882323,
  "lightpink": 16758465,
  "lightsalmon": 16752762,
  "lightseagreen": 2142890,
  "lightskyblue": 8900346,
  "lightslategray": 7833753,
  "lightslategrey": 7833753,
  "lightsteelblue": 11584734,
  "lightyellow": 16777184,
  "lime": 65280,
  "limegreen": 3329330,
  "linen": 16445670,
  "magenta": 16711935,
  "maroon": 8388608,
  "mediumaquamarine": 6737322,
  "mediumblue": 205,
  "mediumorchid": 12211667,
  "mediumpurple": 9662683,
  "mediumseagreen": 3978097,
  "mediumslateblue": 8087790,
  "mediumspringgreen": 64154,
  "mediumturquoise": 4772300,
  "mediumvioletred": 13047173,
  "midnightblue": 1644912,
  "mintcream": 16121850,
  "mistyrose": 16770273,
  "moccasin": 16770229,
  "navajowhite": 16768685,
  "navy": 128,
  "oldlace": 16643558,
  "olive": 8421376,
  "olivedrab": 7048739,
  "orange": 16753920,
  "orangered": 16729344,
  "orchid": 14315734,
  "palegoldenrod": 15657130,
  "palegreen": 10025880,
  "paleturquoise": 11529966,
  "palevioletred": 14381203,
  "papayawhip": 16773077,
  "peachpuff": 16767673,
  "peru": 13468991,
  "pink": 16761035,
  "plum": 14524637,
  "powderblue": 11591910,
  "purple": 8388736,
  "rebeccapurple": 6697881,
  "red": 16711680,
  "rosybrown": 12357519,
  "royalblue": 4286945,
  "saddlebrown": 9127187,
  "salmon": 16416882,
  "sandybrown": 16032864,
  "seagreen": 3050327,
  "seashell": 16774638,
  "sienna": 10506797,
  "silver": 12632256,
  "skyblue": 8900331,
  "slateblue": 6970061,
  "slategray": 7372944,
  "slategrey": 7372944,
  "snow": 16775930,
  "springgreen": 65407,
  "steelblue": 4620980,
  "tan": 13808780,
  "teal": 32896,
  "thistle": 14204888,
  "tomato": 16737095,
  "turquoise": 4251856,
  "violet": 15631086,
  "wheat": 16113331,
  "white": 16777215,
  "whitesmoke": 16119285,
  "yellow": 16776960,
  "yellowgreen": 10145074
};
var _hslA = { h: 0, s: 0, l: 0 };
var _hslB = { h: 0, s: 0, l: 0 };
function hue2rgb(p, q, t) {
  if (t < 0) t += 1;
  if (t > 1) t -= 1;
  if (t < 1 / 6) return p + (q - p) * 6 * t;
  if (t < 1 / 2) return q;
  if (t < 2 / 3) return p + (q - p) * 6 * (2 / 3 - t);
  return p;
}
var Color = class {
  constructor(r, g, b) {
    this.isColor = true;
    this.r = 1;
    this.g = 1;
    this.b = 1;
    return this.set(r, g, b);
  }
  set(r, g, b) {
    if (g === void 0 && b === void 0) {
      const value = r;
      if (value && value.isColor) {
        this.copy(value);
      } else if (typeof value === "number") {
        this.setHex(value);
      } else if (typeof value === "string") {
        this.setStyle(value);
      }
    } else {
      this.setRGB(r, g, b);
    }
    return this;
  }
  setScalar(scalar) {
    this.r = scalar;
    this.g = scalar;
    this.b = scalar;
    return this;
  }
  setHex(hex, colorSpace = SRGBColorSpace) {
    hex = Math.floor(hex);
    this.r = (hex >> 16 & 255) / 255;
    this.g = (hex >> 8 & 255) / 255;
    this.b = (hex & 255) / 255;
    ColorManagement.toWorkingColorSpace(this, colorSpace);
    return this;
  }
  setRGB(r, g, b, colorSpace = ColorManagement.workingColorSpace) {
    this.r = r;
    this.g = g;
    this.b = b;
    ColorManagement.toWorkingColorSpace(this, colorSpace);
    return this;
  }
  setHSL(h, s, l, colorSpace = ColorManagement.workingColorSpace) {
    h = euclideanModulo(h, 1);
    s = clamp(s, 0, 1);
    l = clamp(l, 0, 1);
    if (s === 0) {
      this.r = this.g = this.b = l;
    } else {
      const p = l <= 0.5 ? l * (1 + s) : l + s - l * s;
      const q = 2 * l - p;
      this.r = hue2rgb(q, p, h + 1 / 3);
      this.g = hue2rgb(q, p, h);
      this.b = hue2rgb(q, p, h - 1 / 3);
    }
    ColorManagement.toWorkingColorSpace(this, colorSpace);
    return this;
  }
  setStyle(style, colorSpace = SRGBColorSpace) {
    function handleAlpha(string) {
      if (string === void 0) return;
      if (parseFloat(string) < 1) {
        console.warn("THREE.Color: Alpha component of " + style + " will be ignored.");
      }
    }
    let m;
    if (m = /^(\w+)\(([^\)]*)\)/.exec(style)) {
      let color;
      const name = m[1];
      const components = m[2];
      switch (name) {
        case "rgb":
        case "rgba":
          if (color = /^\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(components)) {
            handleAlpha(color[4]);
            return this.setRGB(
              Math.min(255, parseInt(color[1], 10)) / 255,
              Math.min(255, parseInt(color[2], 10)) / 255,
              Math.min(255, parseInt(color[3], 10)) / 255,
              colorSpace
            );
          }
          if (color = /^\s*(\d+)\%\s*,\s*(\d+)\%\s*,\s*(\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(components)) {
            handleAlpha(color[4]);
            return this.setRGB(
              Math.min(100, parseInt(color[1], 10)) / 100,
              Math.min(100, parseInt(color[2], 10)) / 100,
              Math.min(100, parseInt(color[3], 10)) / 100,
              colorSpace
            );
          }
          break;
        case "hsl":
        case "hsla":
          if (color = /^\s*(\d*\.?\d+)\s*,\s*(\d*\.?\d+)\%\s*,\s*(\d*\.?\d+)\%\s*(?:,\s*(\d*\.?\d+)\s*)?$/.exec(components)) {
            handleAlpha(color[4]);
            return this.setHSL(
              parseFloat(color[1]) / 360,
              parseFloat(color[2]) / 100,
              parseFloat(color[3]) / 100,
              colorSpace
            );
          }
          break;
        default:
          console.warn("THREE.Color: Unknown color model " + style);
      }
    } else if (m = /^\#([A-Fa-f\d]+)$/.exec(style)) {
      const hex = m[1];
      const size2 = hex.length;
      if (size2 === 3) {
        return this.setRGB(
          parseInt(hex.charAt(0), 16) / 15,
          parseInt(hex.charAt(1), 16) / 15,
          parseInt(hex.charAt(2), 16) / 15,
          colorSpace
        );
      } else if (size2 === 6) {
        return this.setHex(parseInt(hex, 16), colorSpace);
      } else {
        console.warn("THREE.Color: Invalid hex color " + style);
      }
    } else if (style && style.length > 0) {
      return this.setColorName(style, colorSpace);
    }
    return this;
  }
  setColorName(style, colorSpace = SRGBColorSpace) {
    const hex = _colorKeywords[style.toLowerCase()];
    if (hex !== void 0) {
      this.setHex(hex, colorSpace);
    } else {
      console.warn("THREE.Color: Unknown color " + style);
    }
    return this;
  }
  clone() {
    return new this.constructor(this.r, this.g, this.b);
  }
  copy(color) {
    this.r = color.r;
    this.g = color.g;
    this.b = color.b;
    return this;
  }
  copySRGBToLinear(color) {
    this.r = SRGBToLinear(color.r);
    this.g = SRGBToLinear(color.g);
    this.b = SRGBToLinear(color.b);
    return this;
  }
  copyLinearToSRGB(color) {
    this.r = LinearToSRGB(color.r);
    this.g = LinearToSRGB(color.g);
    this.b = LinearToSRGB(color.b);
    return this;
  }
  convertSRGBToLinear() {
    this.copySRGBToLinear(this);
    return this;
  }
  convertLinearToSRGB() {
    this.copyLinearToSRGB(this);
    return this;
  }
  getHex(colorSpace = SRGBColorSpace) {
    ColorManagement.fromWorkingColorSpace(_color.copy(this), colorSpace);
    return Math.round(clamp(_color.r * 255, 0, 255)) * 65536 + Math.round(clamp(_color.g * 255, 0, 255)) * 256 + Math.round(clamp(_color.b * 255, 0, 255));
  }
  getHexString(colorSpace = SRGBColorSpace) {
    return ("000000" + this.getHex(colorSpace).toString(16)).slice(-6);
  }
  getHSL(target, colorSpace = ColorManagement.workingColorSpace) {
    ColorManagement.fromWorkingColorSpace(_color.copy(this), colorSpace);
    const r = _color.r, g = _color.g, b = _color.b;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let hue, saturation;
    const lightness = (min + max) / 2;
    if (min === max) {
      hue = 0;
      saturation = 0;
    } else {
      const delta = max - min;
      saturation = lightness <= 0.5 ? delta / (max + min) : delta / (2 - max - min);
      switch (max) {
        case r:
          hue = (g - b) / delta + (g < b ? 6 : 0);
          break;
        case g:
          hue = (b - r) / delta + 2;
          break;
        case b:
          hue = (r - g) / delta + 4;
          break;
      }
      hue /= 6;
    }
    target.h = hue;
    target.s = saturation;
    target.l = lightness;
    return target;
  }
  getRGB(target, colorSpace = ColorManagement.workingColorSpace) {
    ColorManagement.fromWorkingColorSpace(_color.copy(this), colorSpace);
    target.r = _color.r;
    target.g = _color.g;
    target.b = _color.b;
    return target;
  }
  getStyle(colorSpace = SRGBColorSpace) {
    ColorManagement.fromWorkingColorSpace(_color.copy(this), colorSpace);
    const r = _color.r, g = _color.g, b = _color.b;
    if (colorSpace !== SRGBColorSpace) {
      return `color(${colorSpace} ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)})`;
    }
    return `rgb(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)})`;
  }
  offsetHSL(h, s, l) {
    this.getHSL(_hslA);
    return this.setHSL(_hslA.h + h, _hslA.s + s, _hslA.l + l);
  }
  add(color) {
    this.r += color.r;
    this.g += color.g;
    this.b += color.b;
    return this;
  }
  addColors(color1, color2) {
    this.r = color1.r + color2.r;
    this.g = color1.g + color2.g;
    this.b = color1.b + color2.b;
    return this;
  }
  addScalar(s) {
    this.r += s;
    this.g += s;
    this.b += s;
    return this;
  }
  sub(color) {
    this.r = Math.max(0, this.r - color.r);
    this.g = Math.max(0, this.g - color.g);
    this.b = Math.max(0, this.b - color.b);
    return this;
  }
  multiply(color) {
    this.r *= color.r;
    this.g *= color.g;
    this.b *= color.b;
    return this;
  }
  multiplyScalar(s) {
    this.r *= s;
    this.g *= s;
    this.b *= s;
    return this;
  }
  lerp(color, alpha) {
    this.r += (color.r - this.r) * alpha;
    this.g += (color.g - this.g) * alpha;
    this.b += (color.b - this.b) * alpha;
    return this;
  }
  lerpColors(color1, color2, alpha) {
    this.r = color1.r + (color2.r - color1.r) * alpha;
    this.g = color1.g + (color2.g - color1.g) * alpha;
    this.b = color1.b + (color2.b - color1.b) * alpha;
    return this;
  }
  lerpHSL(color, alpha) {
    this.getHSL(_hslA);
    color.getHSL(_hslB);
    const h = lerp(_hslA.h, _hslB.h, alpha);
    const s = lerp(_hslA.s, _hslB.s, alpha);
    const l = lerp(_hslA.l, _hslB.l, alpha);
    this.setHSL(h, s, l);
    return this;
  }
  setFromVector3(v) {
    this.r = v.x;
    this.g = v.y;
    this.b = v.z;
    return this;
  }
  applyMatrix3(m) {
    const r = this.r, g = this.g, b = this.b;
    const e = m.elements;
    this.r = e[0] * r + e[3] * g + e[6] * b;
    this.g = e[1] * r + e[4] * g + e[7] * b;
    this.b = e[2] * r + e[5] * g + e[8] * b;
    return this;
  }
  equals(c) {
    return c.r === this.r && c.g === this.g && c.b === this.b;
  }
  fromArray(array, offset = 0) {
    this.r = array[offset];
    this.g = array[offset + 1];
    this.b = array[offset + 2];
    return this;
  }
  toArray(array = [], offset = 0) {
    array[offset] = this.r;
    array[offset + 1] = this.g;
    array[offset + 2] = this.b;
    return array;
  }
  fromBufferAttribute(attribute, index) {
    this.r = attribute.getX(index);
    this.g = attribute.getY(index);
    this.b = attribute.getZ(index);
    return this;
  }
  toJSON() {
    return this.getHex();
  }
  *[Symbol.iterator]() {
    yield this.r;
    yield this.g;
    yield this.b;
  }
};
var _color = /* @__PURE__ */ new Color();
Color.NAMES = _colorKeywords;
var _materialId = 0;
var Material = class extends EventDispatcher {
  static get type() {
    return "Material";
  }
  get type() {
    return this.constructor.type;
  }
  set type(_value) {
  }
  constructor() {
    super();
    this.isMaterial = true;
    Object.defineProperty(this, "id", { value: _materialId++ });
    this.uuid = generateUUID();
    this.name = "";
    this.blending = NormalBlending;
    this.side = FrontSide;
    this.vertexColors = false;
    this.opacity = 1;
    this.transparent = false;
    this.alphaHash = false;
    this.blendSrc = SrcAlphaFactor;
    this.blendDst = OneMinusSrcAlphaFactor;
    this.blendEquation = AddEquation;
    this.blendSrcAlpha = null;
    this.blendDstAlpha = null;
    this.blendEquationAlpha = null;
    this.blendColor = new Color(0, 0, 0);
    this.blendAlpha = 0;
    this.depthFunc = LessEqualDepth;
    this.depthTest = true;
    this.depthWrite = true;
    this.stencilWriteMask = 255;
    this.stencilFunc = AlwaysStencilFunc;
    this.stencilRef = 0;
    this.stencilFuncMask = 255;
    this.stencilFail = KeepStencilOp;
    this.stencilZFail = KeepStencilOp;
    this.stencilZPass = KeepStencilOp;
    this.stencilWrite = false;
    this.clippingPlanes = null;
    this.clipIntersection = false;
    this.clipShadows = false;
    this.shadowSide = null;
    this.colorWrite = true;
    this.precision = null;
    this.polygonOffset = false;
    this.polygonOffsetFactor = 0;
    this.polygonOffsetUnits = 0;
    this.dithering = false;
    this.alphaToCoverage = false;
    this.premultipliedAlpha = false;
    this.forceSinglePass = false;
    this.visible = true;
    this.toneMapped = true;
    this.userData = {};
    this.version = 0;
    this._alphaTest = 0;
  }
  get alphaTest() {
    return this._alphaTest;
  }
  set alphaTest(value) {
    if (this._alphaTest > 0 !== value > 0) {
      this.version++;
    }
    this._alphaTest = value;
  }
  // onBeforeRender and onBeforeCompile only supported in WebGLRenderer
  onBeforeRender() {
  }
  onBeforeCompile() {
  }
  customProgramCacheKey() {
    return this.onBeforeCompile.toString();
  }
  setValues(values) {
    if (values === void 0) return;
    for (const key in values) {
      const newValue = values[key];
      if (newValue === void 0) {
        console.warn(`THREE.Material: parameter '${key}' has value of undefined.`);
        continue;
      }
      const currentValue = this[key];
      if (currentValue === void 0) {
        console.warn(`THREE.Material: '${key}' is not a property of THREE.${this.type}.`);
        continue;
      }
      if (currentValue && currentValue.isColor) {
        currentValue.set(newValue);
      } else if (currentValue && currentValue.isVector3 && (newValue && newValue.isVector3)) {
        currentValue.copy(newValue);
      } else {
        this[key] = newValue;
      }
    }
  }
  toJSON(meta) {
    const isRootObject = meta === void 0 || typeof meta === "string";
    if (isRootObject) {
      meta = {
        textures: {},
        images: {}
      };
    }
    const data2 = {
      metadata: {
        version: 4.6,
        type: "Material",
        generator: "Material.toJSON"
      }
    };
    data2.uuid = this.uuid;
    data2.type = this.type;
    if (this.name !== "") data2.name = this.name;
    if (this.color && this.color.isColor) data2.color = this.color.getHex();
    if (this.roughness !== void 0) data2.roughness = this.roughness;
    if (this.metalness !== void 0) data2.metalness = this.metalness;
    if (this.sheen !== void 0) data2.sheen = this.sheen;
    if (this.sheenColor && this.sheenColor.isColor) data2.sheenColor = this.sheenColor.getHex();
    if (this.sheenRoughness !== void 0) data2.sheenRoughness = this.sheenRoughness;
    if (this.emissive && this.emissive.isColor) data2.emissive = this.emissive.getHex();
    if (this.emissiveIntensity !== void 0 && this.emissiveIntensity !== 1) data2.emissiveIntensity = this.emissiveIntensity;
    if (this.specular && this.specular.isColor) data2.specular = this.specular.getHex();
    if (this.specularIntensity !== void 0) data2.specularIntensity = this.specularIntensity;
    if (this.specularColor && this.specularColor.isColor) data2.specularColor = this.specularColor.getHex();
    if (this.shininess !== void 0) data2.shininess = this.shininess;
    if (this.clearcoat !== void 0) data2.clearcoat = this.clearcoat;
    if (this.clearcoatRoughness !== void 0) data2.clearcoatRoughness = this.clearcoatRoughness;
    if (this.clearcoatMap && this.clearcoatMap.isTexture) {
      data2.clearcoatMap = this.clearcoatMap.toJSON(meta).uuid;
    }
    if (this.clearcoatRoughnessMap && this.clearcoatRoughnessMap.isTexture) {
      data2.clearcoatRoughnessMap = this.clearcoatRoughnessMap.toJSON(meta).uuid;
    }
    if (this.clearcoatNormalMap && this.clearcoatNormalMap.isTexture) {
      data2.clearcoatNormalMap = this.clearcoatNormalMap.toJSON(meta).uuid;
      data2.clearcoatNormalScale = this.clearcoatNormalScale.toArray();
    }
    if (this.dispersion !== void 0) data2.dispersion = this.dispersion;
    if (this.iridescence !== void 0) data2.iridescence = this.iridescence;
    if (this.iridescenceIOR !== void 0) data2.iridescenceIOR = this.iridescenceIOR;
    if (this.iridescenceThicknessRange !== void 0) data2.iridescenceThicknessRange = this.iridescenceThicknessRange;
    if (this.iridescenceMap && this.iridescenceMap.isTexture) {
      data2.iridescenceMap = this.iridescenceMap.toJSON(meta).uuid;
    }
    if (this.iridescenceThicknessMap && this.iridescenceThicknessMap.isTexture) {
      data2.iridescenceThicknessMap = this.iridescenceThicknessMap.toJSON(meta).uuid;
    }
    if (this.anisotropy !== void 0) data2.anisotropy = this.anisotropy;
    if (this.anisotropyRotation !== void 0) data2.anisotropyRotation = this.anisotropyRotation;
    if (this.anisotropyMap && this.anisotropyMap.isTexture) {
      data2.anisotropyMap = this.anisotropyMap.toJSON(meta).uuid;
    }
    if (this.map && this.map.isTexture) data2.map = this.map.toJSON(meta).uuid;
    if (this.matcap && this.matcap.isTexture) data2.matcap = this.matcap.toJSON(meta).uuid;
    if (this.alphaMap && this.alphaMap.isTexture) data2.alphaMap = this.alphaMap.toJSON(meta).uuid;
    if (this.lightMap && this.lightMap.isTexture) {
      data2.lightMap = this.lightMap.toJSON(meta).uuid;
      data2.lightMapIntensity = this.lightMapIntensity;
    }
    if (this.aoMap && this.aoMap.isTexture) {
      data2.aoMap = this.aoMap.toJSON(meta).uuid;
      data2.aoMapIntensity = this.aoMapIntensity;
    }
    if (this.bumpMap && this.bumpMap.isTexture) {
      data2.bumpMap = this.bumpMap.toJSON(meta).uuid;
      data2.bumpScale = this.bumpScale;
    }
    if (this.normalMap && this.normalMap.isTexture) {
      data2.normalMap = this.normalMap.toJSON(meta).uuid;
      data2.normalMapType = this.normalMapType;
      data2.normalScale = this.normalScale.toArray();
    }
    if (this.displacementMap && this.displacementMap.isTexture) {
      data2.displacementMap = this.displacementMap.toJSON(meta).uuid;
      data2.displacementScale = this.displacementScale;
      data2.displacementBias = this.displacementBias;
    }
    if (this.roughnessMap && this.roughnessMap.isTexture) data2.roughnessMap = this.roughnessMap.toJSON(meta).uuid;
    if (this.metalnessMap && this.metalnessMap.isTexture) data2.metalnessMap = this.metalnessMap.toJSON(meta).uuid;
    if (this.emissiveMap && this.emissiveMap.isTexture) data2.emissiveMap = this.emissiveMap.toJSON(meta).uuid;
    if (this.specularMap && this.specularMap.isTexture) data2.specularMap = this.specularMap.toJSON(meta).uuid;
    if (this.specularIntensityMap && this.specularIntensityMap.isTexture) data2.specularIntensityMap = this.specularIntensityMap.toJSON(meta).uuid;
    if (this.specularColorMap && this.specularColorMap.isTexture) data2.specularColorMap = this.specularColorMap.toJSON(meta).uuid;
    if (this.envMap && this.envMap.isTexture) {
      data2.envMap = this.envMap.toJSON(meta).uuid;
      if (this.combine !== void 0) data2.combine = this.combine;
    }
    if (this.envMapRotation !== void 0) data2.envMapRotation = this.envMapRotation.toArray();
    if (this.envMapIntensity !== void 0) data2.envMapIntensity = this.envMapIntensity;
    if (this.reflectivity !== void 0) data2.reflectivity = this.reflectivity;
    if (this.refractionRatio !== void 0) data2.refractionRatio = this.refractionRatio;
    if (this.gradientMap && this.gradientMap.isTexture) {
      data2.gradientMap = this.gradientMap.toJSON(meta).uuid;
    }
    if (this.transmission !== void 0) data2.transmission = this.transmission;
    if (this.transmissionMap && this.transmissionMap.isTexture) data2.transmissionMap = this.transmissionMap.toJSON(meta).uuid;
    if (this.thickness !== void 0) data2.thickness = this.thickness;
    if (this.thicknessMap && this.thicknessMap.isTexture) data2.thicknessMap = this.thicknessMap.toJSON(meta).uuid;
    if (this.attenuationDistance !== void 0 && this.attenuationDistance !== Infinity) data2.attenuationDistance = this.attenuationDistance;
    if (this.attenuationColor !== void 0) data2.attenuationColor = this.attenuationColor.getHex();
    if (this.size !== void 0) data2.size = this.size;
    if (this.shadowSide !== null) data2.shadowSide = this.shadowSide;
    if (this.sizeAttenuation !== void 0) data2.sizeAttenuation = this.sizeAttenuation;
    if (this.blending !== NormalBlending) data2.blending = this.blending;
    if (this.side !== FrontSide) data2.side = this.side;
    if (this.vertexColors === true) data2.vertexColors = true;
    if (this.opacity < 1) data2.opacity = this.opacity;
    if (this.transparent === true) data2.transparent = true;
    if (this.blendSrc !== SrcAlphaFactor) data2.blendSrc = this.blendSrc;
    if (this.blendDst !== OneMinusSrcAlphaFactor) data2.blendDst = this.blendDst;
    if (this.blendEquation !== AddEquation) data2.blendEquation = this.blendEquation;
    if (this.blendSrcAlpha !== null) data2.blendSrcAlpha = this.blendSrcAlpha;
    if (this.blendDstAlpha !== null) data2.blendDstAlpha = this.blendDstAlpha;
    if (this.blendEquationAlpha !== null) data2.blendEquationAlpha = this.blendEquationAlpha;
    if (this.blendColor && this.blendColor.isColor) data2.blendColor = this.blendColor.getHex();
    if (this.blendAlpha !== 0) data2.blendAlpha = this.blendAlpha;
    if (this.depthFunc !== LessEqualDepth) data2.depthFunc = this.depthFunc;
    if (this.depthTest === false) data2.depthTest = this.depthTest;
    if (this.depthWrite === false) data2.depthWrite = this.depthWrite;
    if (this.colorWrite === false) data2.colorWrite = this.colorWrite;
    if (this.stencilWriteMask !== 255) data2.stencilWriteMask = this.stencilWriteMask;
    if (this.stencilFunc !== AlwaysStencilFunc) data2.stencilFunc = this.stencilFunc;
    if (this.stencilRef !== 0) data2.stencilRef = this.stencilRef;
    if (this.stencilFuncMask !== 255) data2.stencilFuncMask = this.stencilFuncMask;
    if (this.stencilFail !== KeepStencilOp) data2.stencilFail = this.stencilFail;
    if (this.stencilZFail !== KeepStencilOp) data2.stencilZFail = this.stencilZFail;
    if (this.stencilZPass !== KeepStencilOp) data2.stencilZPass = this.stencilZPass;
    if (this.stencilWrite === true) data2.stencilWrite = this.stencilWrite;
    if (this.rotation !== void 0 && this.rotation !== 0) data2.rotation = this.rotation;
    if (this.polygonOffset === true) data2.polygonOffset = true;
    if (this.polygonOffsetFactor !== 0) data2.polygonOffsetFactor = this.polygonOffsetFactor;
    if (this.polygonOffsetUnits !== 0) data2.polygonOffsetUnits = this.polygonOffsetUnits;
    if (this.linewidth !== void 0 && this.linewidth !== 1) data2.linewidth = this.linewidth;
    if (this.dashSize !== void 0) data2.dashSize = this.dashSize;
    if (this.gapSize !== void 0) data2.gapSize = this.gapSize;
    if (this.scale !== void 0) data2.scale = this.scale;
    if (this.dithering === true) data2.dithering = true;
    if (this.alphaTest > 0) data2.alphaTest = this.alphaTest;
    if (this.alphaHash === true) data2.alphaHash = true;
    if (this.alphaToCoverage === true) data2.alphaToCoverage = true;
    if (this.premultipliedAlpha === true) data2.premultipliedAlpha = true;
    if (this.forceSinglePass === true) data2.forceSinglePass = true;
    if (this.wireframe === true) data2.wireframe = true;
    if (this.wireframeLinewidth > 1) data2.wireframeLinewidth = this.wireframeLinewidth;
    if (this.wireframeLinecap !== "round") data2.wireframeLinecap = this.wireframeLinecap;
    if (this.wireframeLinejoin !== "round") data2.wireframeLinejoin = this.wireframeLinejoin;
    if (this.flatShading === true) data2.flatShading = true;
    if (this.visible === false) data2.visible = false;
    if (this.toneMapped === false) data2.toneMapped = false;
    if (this.fog === false) data2.fog = false;
    if (Object.keys(this.userData).length > 0) data2.userData = this.userData;
    function extractFromCache(cache) {
      const values = [];
      for (const key in cache) {
        const data3 = cache[key];
        delete data3.metadata;
        values.push(data3);
      }
      return values;
    }
    if (isRootObject) {
      const textures = extractFromCache(meta.textures);
      const images = extractFromCache(meta.images);
      if (textures.length > 0) data2.textures = textures;
      if (images.length > 0) data2.images = images;
    }
    return data2;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(source) {
    this.name = source.name;
    this.blending = source.blending;
    this.side = source.side;
    this.vertexColors = source.vertexColors;
    this.opacity = source.opacity;
    this.transparent = source.transparent;
    this.blendSrc = source.blendSrc;
    this.blendDst = source.blendDst;
    this.blendEquation = source.blendEquation;
    this.blendSrcAlpha = source.blendSrcAlpha;
    this.blendDstAlpha = source.blendDstAlpha;
    this.blendEquationAlpha = source.blendEquationAlpha;
    this.blendColor.copy(source.blendColor);
    this.blendAlpha = source.blendAlpha;
    this.depthFunc = source.depthFunc;
    this.depthTest = source.depthTest;
    this.depthWrite = source.depthWrite;
    this.stencilWriteMask = source.stencilWriteMask;
    this.stencilFunc = source.stencilFunc;
    this.stencilRef = source.stencilRef;
    this.stencilFuncMask = source.stencilFuncMask;
    this.stencilFail = source.stencilFail;
    this.stencilZFail = source.stencilZFail;
    this.stencilZPass = source.stencilZPass;
    this.stencilWrite = source.stencilWrite;
    const srcPlanes = source.clippingPlanes;
    let dstPlanes = null;
    if (srcPlanes !== null) {
      const n = srcPlanes.length;
      dstPlanes = new Array(n);
      for (let i = 0; i !== n; ++i) {
        dstPlanes[i] = srcPlanes[i].clone();
      }
    }
    this.clippingPlanes = dstPlanes;
    this.clipIntersection = source.clipIntersection;
    this.clipShadows = source.clipShadows;
    this.shadowSide = source.shadowSide;
    this.colorWrite = source.colorWrite;
    this.precision = source.precision;
    this.polygonOffset = source.polygonOffset;
    this.polygonOffsetFactor = source.polygonOffsetFactor;
    this.polygonOffsetUnits = source.polygonOffsetUnits;
    this.dithering = source.dithering;
    this.alphaTest = source.alphaTest;
    this.alphaHash = source.alphaHash;
    this.alphaToCoverage = source.alphaToCoverage;
    this.premultipliedAlpha = source.premultipliedAlpha;
    this.forceSinglePass = source.forceSinglePass;
    this.visible = source.visible;
    this.toneMapped = source.toneMapped;
    this.userData = JSON.parse(JSON.stringify(source.userData));
    return this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
  set needsUpdate(value) {
    if (value === true) this.version++;
  }
  onBuild() {
    console.warn("Material: onBuild() has been removed.");
  }
};
var MeshBasicMaterial = class extends Material {
  static get type() {
    return "MeshBasicMaterial";
  }
  constructor(parameters) {
    super();
    this.isMeshBasicMaterial = true;
    this.color = new Color(16777215);
    this.map = null;
    this.lightMap = null;
    this.lightMapIntensity = 1;
    this.aoMap = null;
    this.aoMapIntensity = 1;
    this.specularMap = null;
    this.alphaMap = null;
    this.envMap = null;
    this.envMapRotation = new Euler();
    this.combine = MultiplyOperation;
    this.reflectivity = 1;
    this.refractionRatio = 0.98;
    this.wireframe = false;
    this.wireframeLinewidth = 1;
    this.wireframeLinecap = "round";
    this.wireframeLinejoin = "round";
    this.fog = true;
    this.setValues(parameters);
  }
  copy(source) {
    super.copy(source);
    this.color.copy(source.color);
    this.map = source.map;
    this.lightMap = source.lightMap;
    this.lightMapIntensity = source.lightMapIntensity;
    this.aoMap = source.aoMap;
    this.aoMapIntensity = source.aoMapIntensity;
    this.specularMap = source.specularMap;
    this.alphaMap = source.alphaMap;
    this.envMap = source.envMap;
    this.envMapRotation.copy(source.envMapRotation);
    this.combine = source.combine;
    this.reflectivity = source.reflectivity;
    this.refractionRatio = source.refractionRatio;
    this.wireframe = source.wireframe;
    this.wireframeLinewidth = source.wireframeLinewidth;
    this.wireframeLinecap = source.wireframeLinecap;
    this.wireframeLinejoin = source.wireframeLinejoin;
    this.fog = source.fog;
    return this;
  }
};
var _vector$9 = /* @__PURE__ */ new Vector3();
var _vector2$1 = /* @__PURE__ */ new Vector2();
var BufferAttribute = class {
  constructor(array, itemSize, normalized = false) {
    if (Array.isArray(array)) {
      throw new TypeError("THREE.BufferAttribute: array should be a Typed Array.");
    }
    this.isBufferAttribute = true;
    this.name = "";
    this.array = array;
    this.itemSize = itemSize;
    this.count = array !== void 0 ? array.length / itemSize : 0;
    this.normalized = normalized;
    this.usage = StaticDrawUsage;
    this.updateRanges = [];
    this.gpuType = FloatType;
    this.version = 0;
  }
  onUploadCallback() {
  }
  set needsUpdate(value) {
    if (value === true) this.version++;
  }
  setUsage(value) {
    this.usage = value;
    return this;
  }
  addUpdateRange(start, count) {
    this.updateRanges.push({ start, count });
  }
  clearUpdateRanges() {
    this.updateRanges.length = 0;
  }
  copy(source) {
    this.name = source.name;
    this.array = new source.array.constructor(source.array);
    this.itemSize = source.itemSize;
    this.count = source.count;
    this.normalized = source.normalized;
    this.usage = source.usage;
    this.gpuType = source.gpuType;
    return this;
  }
  copyAt(index1, attribute, index2) {
    index1 *= this.itemSize;
    index2 *= attribute.itemSize;
    for (let i = 0, l = this.itemSize; i < l; i++) {
      this.array[index1 + i] = attribute.array[index2 + i];
    }
    return this;
  }
  copyArray(array) {
    this.array.set(array);
    return this;
  }
  applyMatrix3(m) {
    if (this.itemSize === 2) {
      for (let i = 0, l = this.count; i < l; i++) {
        _vector2$1.fromBufferAttribute(this, i);
        _vector2$1.applyMatrix3(m);
        this.setXY(i, _vector2$1.x, _vector2$1.y);
      }
    } else if (this.itemSize === 3) {
      for (let i = 0, l = this.count; i < l; i++) {
        _vector$9.fromBufferAttribute(this, i);
        _vector$9.applyMatrix3(m);
        this.setXYZ(i, _vector$9.x, _vector$9.y, _vector$9.z);
      }
    }
    return this;
  }
  applyMatrix4(m) {
    for (let i = 0, l = this.count; i < l; i++) {
      _vector$9.fromBufferAttribute(this, i);
      _vector$9.applyMatrix4(m);
      this.setXYZ(i, _vector$9.x, _vector$9.y, _vector$9.z);
    }
    return this;
  }
  applyNormalMatrix(m) {
    for (let i = 0, l = this.count; i < l; i++) {
      _vector$9.fromBufferAttribute(this, i);
      _vector$9.applyNormalMatrix(m);
      this.setXYZ(i, _vector$9.x, _vector$9.y, _vector$9.z);
    }
    return this;
  }
  transformDirection(m) {
    for (let i = 0, l = this.count; i < l; i++) {
      _vector$9.fromBufferAttribute(this, i);
      _vector$9.transformDirection(m);
      this.setXYZ(i, _vector$9.x, _vector$9.y, _vector$9.z);
    }
    return this;
  }
  set(value, offset = 0) {
    this.array.set(value, offset);
    return this;
  }
  getComponent(index, component) {
    let value = this.array[index * this.itemSize + component];
    if (this.normalized) value = denormalize(value, this.array);
    return value;
  }
  setComponent(index, component, value) {
    if (this.normalized) value = normalize(value, this.array);
    this.array[index * this.itemSize + component] = value;
    return this;
  }
  getX(index) {
    let x = this.array[index * this.itemSize];
    if (this.normalized) x = denormalize(x, this.array);
    return x;
  }
  setX(index, x) {
    if (this.normalized) x = normalize(x, this.array);
    this.array[index * this.itemSize] = x;
    return this;
  }
  getY(index) {
    let y = this.array[index * this.itemSize + 1];
    if (this.normalized) y = denormalize(y, this.array);
    return y;
  }
  setY(index, y) {
    if (this.normalized) y = normalize(y, this.array);
    this.array[index * this.itemSize + 1] = y;
    return this;
  }
  getZ(index) {
    let z = this.array[index * this.itemSize + 2];
    if (this.normalized) z = denormalize(z, this.array);
    return z;
  }
  setZ(index, z) {
    if (this.normalized) z = normalize(z, this.array);
    this.array[index * this.itemSize + 2] = z;
    return this;
  }
  getW(index) {
    let w = this.array[index * this.itemSize + 3];
    if (this.normalized) w = denormalize(w, this.array);
    return w;
  }
  setW(index, w) {
    if (this.normalized) w = normalize(w, this.array);
    this.array[index * this.itemSize + 3] = w;
    return this;
  }
  setXY(index, x, y) {
    index *= this.itemSize;
    if (this.normalized) {
      x = normalize(x, this.array);
      y = normalize(y, this.array);
    }
    this.array[index + 0] = x;
    this.array[index + 1] = y;
    return this;
  }
  setXYZ(index, x, y, z) {
    index *= this.itemSize;
    if (this.normalized) {
      x = normalize(x, this.array);
      y = normalize(y, this.array);
      z = normalize(z, this.array);
    }
    this.array[index + 0] = x;
    this.array[index + 1] = y;
    this.array[index + 2] = z;
    return this;
  }
  setXYZW(index, x, y, z, w) {
    index *= this.itemSize;
    if (this.normalized) {
      x = normalize(x, this.array);
      y = normalize(y, this.array);
      z = normalize(z, this.array);
      w = normalize(w, this.array);
    }
    this.array[index + 0] = x;
    this.array[index + 1] = y;
    this.array[index + 2] = z;
    this.array[index + 3] = w;
    return this;
  }
  onUpload(callback) {
    this.onUploadCallback = callback;
    return this;
  }
  clone() {
    return new this.constructor(this.array, this.itemSize).copy(this);
  }
  toJSON() {
    const data2 = {
      itemSize: this.itemSize,
      type: this.array.constructor.name,
      array: Array.from(this.array),
      normalized: this.normalized
    };
    if (this.name !== "") data2.name = this.name;
    if (this.usage !== StaticDrawUsage) data2.usage = this.usage;
    return data2;
  }
};
var Uint16BufferAttribute = class extends BufferAttribute {
  constructor(array, itemSize, normalized) {
    super(new Uint16Array(array), itemSize, normalized);
  }
};
var Uint32BufferAttribute = class extends BufferAttribute {
  constructor(array, itemSize, normalized) {
    super(new Uint32Array(array), itemSize, normalized);
  }
};
var Float32BufferAttribute = class extends BufferAttribute {
  constructor(array, itemSize, normalized) {
    super(new Float32Array(array), itemSize, normalized);
  }
};
var _id$2 = 0;
var _m1$2 = /* @__PURE__ */ new Matrix4();
var _obj = /* @__PURE__ */ new Object3D();
var _offset = /* @__PURE__ */ new Vector3();
var _box$2 = /* @__PURE__ */ new Box3();
var _boxMorphTargets = /* @__PURE__ */ new Box3();
var _vector$8 = /* @__PURE__ */ new Vector3();
var BufferGeometry = class _BufferGeometry extends EventDispatcher {
  constructor() {
    super();
    this.isBufferGeometry = true;
    Object.defineProperty(this, "id", { value: _id$2++ });
    this.uuid = generateUUID();
    this.name = "";
    this.type = "BufferGeometry";
    this.index = null;
    this.indirect = null;
    this.attributes = {};
    this.morphAttributes = {};
    this.morphTargetsRelative = false;
    this.groups = [];
    this.boundingBox = null;
    this.boundingSphere = null;
    this.drawRange = { start: 0, count: Infinity };
    this.userData = {};
  }
  getIndex() {
    return this.index;
  }
  setIndex(index) {
    if (Array.isArray(index)) {
      this.index = new (arrayNeedsUint32(index) ? Uint32BufferAttribute : Uint16BufferAttribute)(index, 1);
    } else {
      this.index = index;
    }
    return this;
  }
  setIndirect(indirect) {
    this.indirect = indirect;
    return this;
  }
  getIndirect() {
    return this.indirect;
  }
  getAttribute(name) {
    return this.attributes[name];
  }
  setAttribute(name, attribute) {
    this.attributes[name] = attribute;
    return this;
  }
  deleteAttribute(name) {
    delete this.attributes[name];
    return this;
  }
  hasAttribute(name) {
    return this.attributes[name] !== void 0;
  }
  addGroup(start, count, materialIndex = 0) {
    this.groups.push({
      start,
      count,
      materialIndex
    });
  }
  clearGroups() {
    this.groups = [];
  }
  setDrawRange(start, count) {
    this.drawRange.start = start;
    this.drawRange.count = count;
  }
  applyMatrix4(matrix) {
    const position = this.attributes.position;
    if (position !== void 0) {
      position.applyMatrix4(matrix);
      position.needsUpdate = true;
    }
    const normal = this.attributes.normal;
    if (normal !== void 0) {
      const normalMatrix = new Matrix3().getNormalMatrix(matrix);
      normal.applyNormalMatrix(normalMatrix);
      normal.needsUpdate = true;
    }
    const tangent = this.attributes.tangent;
    if (tangent !== void 0) {
      tangent.transformDirection(matrix);
      tangent.needsUpdate = true;
    }
    if (this.boundingBox !== null) {
      this.computeBoundingBox();
    }
    if (this.boundingSphere !== null) {
      this.computeBoundingSphere();
    }
    return this;
  }
  applyQuaternion(q) {
    _m1$2.makeRotationFromQuaternion(q);
    this.applyMatrix4(_m1$2);
    return this;
  }
  rotateX(angle) {
    _m1$2.makeRotationX(angle);
    this.applyMatrix4(_m1$2);
    return this;
  }
  rotateY(angle) {
    _m1$2.makeRotationY(angle);
    this.applyMatrix4(_m1$2);
    return this;
  }
  rotateZ(angle) {
    _m1$2.makeRotationZ(angle);
    this.applyMatrix4(_m1$2);
    return this;
  }
  translate(x, y, z) {
    _m1$2.makeTranslation(x, y, z);
    this.applyMatrix4(_m1$2);
    return this;
  }
  scale(x, y, z) {
    _m1$2.makeScale(x, y, z);
    this.applyMatrix4(_m1$2);
    return this;
  }
  lookAt(vector) {
    _obj.lookAt(vector);
    _obj.updateMatrix();
    this.applyMatrix4(_obj.matrix);
    return this;
  }
  center() {
    this.computeBoundingBox();
    this.boundingBox.getCenter(_offset).negate();
    this.translate(_offset.x, _offset.y, _offset.z);
    return this;
  }
  setFromPoints(points) {
    const positionAttribute = this.getAttribute("position");
    if (positionAttribute === void 0) {
      const position = [];
      for (let i = 0, l = points.length; i < l; i++) {
        const point = points[i];
        position.push(point.x, point.y, point.z || 0);
      }
      this.setAttribute("position", new Float32BufferAttribute(position, 3));
    } else {
      for (let i = 0, l = positionAttribute.count; i < l; i++) {
        const point = points[i];
        positionAttribute.setXYZ(i, point.x, point.y, point.z || 0);
      }
      if (points.length > positionAttribute.count) {
        console.warn("THREE.BufferGeometry: Buffer size too small for points data. Use .dispose() and create a new geometry.");
      }
      positionAttribute.needsUpdate = true;
    }
    return this;
  }
  computeBoundingBox() {
    if (this.boundingBox === null) {
      this.boundingBox = new Box3();
    }
    const position = this.attributes.position;
    const morphAttributesPosition = this.morphAttributes.position;
    if (position && position.isGLBufferAttribute) {
      console.error("THREE.BufferGeometry.computeBoundingBox(): GLBufferAttribute requires a manual bounding box.", this);
      this.boundingBox.set(
        new Vector3(-Infinity, -Infinity, -Infinity),
        new Vector3(Infinity, Infinity, Infinity)
      );
      return;
    }
    if (position !== void 0) {
      this.boundingBox.setFromBufferAttribute(position);
      if (morphAttributesPosition) {
        for (let i = 0, il = morphAttributesPosition.length; i < il; i++) {
          const morphAttribute = morphAttributesPosition[i];
          _box$2.setFromBufferAttribute(morphAttribute);
          if (this.morphTargetsRelative) {
            _vector$8.addVectors(this.boundingBox.min, _box$2.min);
            this.boundingBox.expandByPoint(_vector$8);
            _vector$8.addVectors(this.boundingBox.max, _box$2.max);
            this.boundingBox.expandByPoint(_vector$8);
          } else {
            this.boundingBox.expandByPoint(_box$2.min);
            this.boundingBox.expandByPoint(_box$2.max);
          }
        }
      }
    } else {
      this.boundingBox.makeEmpty();
    }
    if (isNaN(this.boundingBox.min.x) || isNaN(this.boundingBox.min.y) || isNaN(this.boundingBox.min.z)) {
      console.error('THREE.BufferGeometry.computeBoundingBox(): Computed min/max have NaN values. The "position" attribute is likely to have NaN values.', this);
    }
  }
  computeBoundingSphere() {
    if (this.boundingSphere === null) {
      this.boundingSphere = new Sphere();
    }
    const position = this.attributes.position;
    const morphAttributesPosition = this.morphAttributes.position;
    if (position && position.isGLBufferAttribute) {
      console.error("THREE.BufferGeometry.computeBoundingSphere(): GLBufferAttribute requires a manual bounding sphere.", this);
      this.boundingSphere.set(new Vector3(), Infinity);
      return;
    }
    if (position) {
      const center = this.boundingSphere.center;
      _box$2.setFromBufferAttribute(position);
      if (morphAttributesPosition) {
        for (let i = 0, il = morphAttributesPosition.length; i < il; i++) {
          const morphAttribute = morphAttributesPosition[i];
          _boxMorphTargets.setFromBufferAttribute(morphAttribute);
          if (this.morphTargetsRelative) {
            _vector$8.addVectors(_box$2.min, _boxMorphTargets.min);
            _box$2.expandByPoint(_vector$8);
            _vector$8.addVectors(_box$2.max, _boxMorphTargets.max);
            _box$2.expandByPoint(_vector$8);
          } else {
            _box$2.expandByPoint(_boxMorphTargets.min);
            _box$2.expandByPoint(_boxMorphTargets.max);
          }
        }
      }
      _box$2.getCenter(center);
      let maxRadiusSq = 0;
      for (let i = 0, il = position.count; i < il; i++) {
        _vector$8.fromBufferAttribute(position, i);
        maxRadiusSq = Math.max(maxRadiusSq, center.distanceToSquared(_vector$8));
      }
      if (morphAttributesPosition) {
        for (let i = 0, il = morphAttributesPosition.length; i < il; i++) {
          const morphAttribute = morphAttributesPosition[i];
          const morphTargetsRelative = this.morphTargetsRelative;
          for (let j = 0, jl = morphAttribute.count; j < jl; j++) {
            _vector$8.fromBufferAttribute(morphAttribute, j);
            if (morphTargetsRelative) {
              _offset.fromBufferAttribute(position, j);
              _vector$8.add(_offset);
            }
            maxRadiusSq = Math.max(maxRadiusSq, center.distanceToSquared(_vector$8));
          }
        }
      }
      this.boundingSphere.radius = Math.sqrt(maxRadiusSq);
      if (isNaN(this.boundingSphere.radius)) {
        console.error('THREE.BufferGeometry.computeBoundingSphere(): Computed radius is NaN. The "position" attribute is likely to have NaN values.', this);
      }
    }
  }
  computeTangents() {
    const index = this.index;
    const attributes = this.attributes;
    if (index === null || attributes.position === void 0 || attributes.normal === void 0 || attributes.uv === void 0) {
      console.error("THREE.BufferGeometry: .computeTangents() failed. Missing required attributes (index, position, normal or uv)");
      return;
    }
    const positionAttribute = attributes.position;
    const normalAttribute = attributes.normal;
    const uvAttribute = attributes.uv;
    if (this.hasAttribute("tangent") === false) {
      this.setAttribute("tangent", new BufferAttribute(new Float32Array(4 * positionAttribute.count), 4));
    }
    const tangentAttribute = this.getAttribute("tangent");
    const tan1 = [], tan2 = [];
    for (let i = 0; i < positionAttribute.count; i++) {
      tan1[i] = new Vector3();
      tan2[i] = new Vector3();
    }
    const vA = new Vector3(), vB = new Vector3(), vC = new Vector3(), uvA = new Vector2(), uvB = new Vector2(), uvC = new Vector2(), sdir = new Vector3(), tdir = new Vector3();
    function handleTriangle(a, b, c) {
      vA.fromBufferAttribute(positionAttribute, a);
      vB.fromBufferAttribute(positionAttribute, b);
      vC.fromBufferAttribute(positionAttribute, c);
      uvA.fromBufferAttribute(uvAttribute, a);
      uvB.fromBufferAttribute(uvAttribute, b);
      uvC.fromBufferAttribute(uvAttribute, c);
      vB.sub(vA);
      vC.sub(vA);
      uvB.sub(uvA);
      uvC.sub(uvA);
      const r = 1 / (uvB.x * uvC.y - uvC.x * uvB.y);
      if (!isFinite(r)) return;
      sdir.copy(vB).multiplyScalar(uvC.y).addScaledVector(vC, -uvB.y).multiplyScalar(r);
      tdir.copy(vC).multiplyScalar(uvB.x).addScaledVector(vB, -uvC.x).multiplyScalar(r);
      tan1[a].add(sdir);
      tan1[b].add(sdir);
      tan1[c].add(sdir);
      tan2[a].add(tdir);
      tan2[b].add(tdir);
      tan2[c].add(tdir);
    }
    let groups = this.groups;
    if (groups.length === 0) {
      groups = [{
        start: 0,
        count: index.count
      }];
    }
    for (let i = 0, il = groups.length; i < il; ++i) {
      const group = groups[i];
      const start = group.start;
      const count = group.count;
      for (let j = start, jl = start + count; j < jl; j += 3) {
        handleTriangle(
          index.getX(j + 0),
          index.getX(j + 1),
          index.getX(j + 2)
        );
      }
    }
    const tmp2 = new Vector3(), tmp22 = new Vector3();
    const n = new Vector3(), n2 = new Vector3();
    function handleVertex(v) {
      n.fromBufferAttribute(normalAttribute, v);
      n2.copy(n);
      const t = tan1[v];
      tmp2.copy(t);
      tmp2.sub(n.multiplyScalar(n.dot(t))).normalize();
      tmp22.crossVectors(n2, t);
      const test = tmp22.dot(tan2[v]);
      const w = test < 0 ? -1 : 1;
      tangentAttribute.setXYZW(v, tmp2.x, tmp2.y, tmp2.z, w);
    }
    for (let i = 0, il = groups.length; i < il; ++i) {
      const group = groups[i];
      const start = group.start;
      const count = group.count;
      for (let j = start, jl = start + count; j < jl; j += 3) {
        handleVertex(index.getX(j + 0));
        handleVertex(index.getX(j + 1));
        handleVertex(index.getX(j + 2));
      }
    }
  }
  computeVertexNormals() {
    const index = this.index;
    const positionAttribute = this.getAttribute("position");
    if (positionAttribute !== void 0) {
      let normalAttribute = this.getAttribute("normal");
      if (normalAttribute === void 0) {
        normalAttribute = new BufferAttribute(new Float32Array(positionAttribute.count * 3), 3);
        this.setAttribute("normal", normalAttribute);
      } else {
        for (let i = 0, il = normalAttribute.count; i < il; i++) {
          normalAttribute.setXYZ(i, 0, 0, 0);
        }
      }
      const pA = new Vector3(), pB = new Vector3(), pC = new Vector3();
      const nA = new Vector3(), nB = new Vector3(), nC = new Vector3();
      const cb = new Vector3(), ab = new Vector3();
      if (index) {
        for (let i = 0, il = index.count; i < il; i += 3) {
          const vA = index.getX(i + 0);
          const vB = index.getX(i + 1);
          const vC = index.getX(i + 2);
          pA.fromBufferAttribute(positionAttribute, vA);
          pB.fromBufferAttribute(positionAttribute, vB);
          pC.fromBufferAttribute(positionAttribute, vC);
          cb.subVectors(pC, pB);
          ab.subVectors(pA, pB);
          cb.cross(ab);
          nA.fromBufferAttribute(normalAttribute, vA);
          nB.fromBufferAttribute(normalAttribute, vB);
          nC.fromBufferAttribute(normalAttribute, vC);
          nA.add(cb);
          nB.add(cb);
          nC.add(cb);
          normalAttribute.setXYZ(vA, nA.x, nA.y, nA.z);
          normalAttribute.setXYZ(vB, nB.x, nB.y, nB.z);
          normalAttribute.setXYZ(vC, nC.x, nC.y, nC.z);
        }
      } else {
        for (let i = 0, il = positionAttribute.count; i < il; i += 3) {
          pA.fromBufferAttribute(positionAttribute, i + 0);
          pB.fromBufferAttribute(positionAttribute, i + 1);
          pC.fromBufferAttribute(positionAttribute, i + 2);
          cb.subVectors(pC, pB);
          ab.subVectors(pA, pB);
          cb.cross(ab);
          normalAttribute.setXYZ(i + 0, cb.x, cb.y, cb.z);
          normalAttribute.setXYZ(i + 1, cb.x, cb.y, cb.z);
          normalAttribute.setXYZ(i + 2, cb.x, cb.y, cb.z);
        }
      }
      this.normalizeNormals();
      normalAttribute.needsUpdate = true;
    }
  }
  normalizeNormals() {
    const normals = this.attributes.normal;
    for (let i = 0, il = normals.count; i < il; i++) {
      _vector$8.fromBufferAttribute(normals, i);
      _vector$8.normalize();
      normals.setXYZ(i, _vector$8.x, _vector$8.y, _vector$8.z);
    }
  }
  toNonIndexed() {
    function convertBufferAttribute(attribute, indices2) {
      const array = attribute.array;
      const itemSize = attribute.itemSize;
      const normalized = attribute.normalized;
      const array2 = new array.constructor(indices2.length * itemSize);
      let index = 0, index2 = 0;
      for (let i = 0, l = indices2.length; i < l; i++) {
        if (attribute.isInterleavedBufferAttribute) {
          index = indices2[i] * attribute.data.stride + attribute.offset;
        } else {
          index = indices2[i] * itemSize;
        }
        for (let j = 0; j < itemSize; j++) {
          array2[index2++] = array[index++];
        }
      }
      return new BufferAttribute(array2, itemSize, normalized);
    }
    if (this.index === null) {
      console.warn("THREE.BufferGeometry.toNonIndexed(): BufferGeometry is already non-indexed.");
      return this;
    }
    const geometry2 = new _BufferGeometry();
    const indices = this.index.array;
    const attributes = this.attributes;
    for (const name in attributes) {
      const attribute = attributes[name];
      const newAttribute = convertBufferAttribute(attribute, indices);
      geometry2.setAttribute(name, newAttribute);
    }
    const morphAttributes = this.morphAttributes;
    for (const name in morphAttributes) {
      const morphArray = [];
      const morphAttribute = morphAttributes[name];
      for (let i = 0, il = morphAttribute.length; i < il; i++) {
        const attribute = morphAttribute[i];
        const newAttribute = convertBufferAttribute(attribute, indices);
        morphArray.push(newAttribute);
      }
      geometry2.morphAttributes[name] = morphArray;
    }
    geometry2.morphTargetsRelative = this.morphTargetsRelative;
    const groups = this.groups;
    for (let i = 0, l = groups.length; i < l; i++) {
      const group = groups[i];
      geometry2.addGroup(group.start, group.count, group.materialIndex);
    }
    return geometry2;
  }
  toJSON() {
    const data2 = {
      metadata: {
        version: 4.6,
        type: "BufferGeometry",
        generator: "BufferGeometry.toJSON"
      }
    };
    data2.uuid = this.uuid;
    data2.type = this.type;
    if (this.name !== "") data2.name = this.name;
    if (Object.keys(this.userData).length > 0) data2.userData = this.userData;
    if (this.parameters !== void 0) {
      const parameters = this.parameters;
      for (const key in parameters) {
        if (parameters[key] !== void 0) data2[key] = parameters[key];
      }
      return data2;
    }
    data2.data = { attributes: {} };
    const index = this.index;
    if (index !== null) {
      data2.data.index = {
        type: index.array.constructor.name,
        array: Array.prototype.slice.call(index.array)
      };
    }
    const attributes = this.attributes;
    for (const key in attributes) {
      const attribute = attributes[key];
      data2.data.attributes[key] = attribute.toJSON(data2.data);
    }
    const morphAttributes = {};
    let hasMorphAttributes = false;
    for (const key in this.morphAttributes) {
      const attributeArray = this.morphAttributes[key];
      const array = [];
      for (let i = 0, il = attributeArray.length; i < il; i++) {
        const attribute = attributeArray[i];
        array.push(attribute.toJSON(data2.data));
      }
      if (array.length > 0) {
        morphAttributes[key] = array;
        hasMorphAttributes = true;
      }
    }
    if (hasMorphAttributes) {
      data2.data.morphAttributes = morphAttributes;
      data2.data.morphTargetsRelative = this.morphTargetsRelative;
    }
    const groups = this.groups;
    if (groups.length > 0) {
      data2.data.groups = JSON.parse(JSON.stringify(groups));
    }
    const boundingSphere = this.boundingSphere;
    if (boundingSphere !== null) {
      data2.data.boundingSphere = {
        center: boundingSphere.center.toArray(),
        radius: boundingSphere.radius
      };
    }
    return data2;
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(source) {
    this.index = null;
    this.attributes = {};
    this.morphAttributes = {};
    this.groups = [];
    this.boundingBox = null;
    this.boundingSphere = null;
    const data2 = {};
    this.name = source.name;
    const index = source.index;
    if (index !== null) {
      this.setIndex(index.clone(data2));
    }
    const attributes = source.attributes;
    for (const name in attributes) {
      const attribute = attributes[name];
      this.setAttribute(name, attribute.clone(data2));
    }
    const morphAttributes = source.morphAttributes;
    for (const name in morphAttributes) {
      const array = [];
      const morphAttribute = morphAttributes[name];
      for (let i = 0, l = morphAttribute.length; i < l; i++) {
        array.push(morphAttribute[i].clone(data2));
      }
      this.morphAttributes[name] = array;
    }
    this.morphTargetsRelative = source.morphTargetsRelative;
    const groups = source.groups;
    for (let i = 0, l = groups.length; i < l; i++) {
      const group = groups[i];
      this.addGroup(group.start, group.count, group.materialIndex);
    }
    const boundingBox = source.boundingBox;
    if (boundingBox !== null) {
      this.boundingBox = boundingBox.clone();
    }
    const boundingSphere = source.boundingSphere;
    if (boundingSphere !== null) {
      this.boundingSphere = boundingSphere.clone();
    }
    this.drawRange.start = source.drawRange.start;
    this.drawRange.count = source.drawRange.count;
    this.userData = source.userData;
    return this;
  }
  dispose() {
    this.dispatchEvent({ type: "dispose" });
  }
};
var _inverseMatrix$3 = /* @__PURE__ */ new Matrix4();
var _ray$3 = /* @__PURE__ */ new Ray();
var _sphere$6 = /* @__PURE__ */ new Sphere();
var _sphereHitAt = /* @__PURE__ */ new Vector3();
var _vA$1 = /* @__PURE__ */ new Vector3();
var _vB$1 = /* @__PURE__ */ new Vector3();
var _vC$1 = /* @__PURE__ */ new Vector3();
var _tempA = /* @__PURE__ */ new Vector3();
var _morphA = /* @__PURE__ */ new Vector3();
var _intersectionPoint = /* @__PURE__ */ new Vector3();
var _intersectionPointWorld = /* @__PURE__ */ new Vector3();
var Mesh = class extends Object3D {
  constructor(geometry = new BufferGeometry(), material = new MeshBasicMaterial()) {
    super();
    this.isMesh = true;
    this.type = "Mesh";
    this.geometry = geometry;
    this.material = material;
    this.updateMorphTargets();
  }
  copy(source, recursive) {
    super.copy(source, recursive);
    if (source.morphTargetInfluences !== void 0) {
      this.morphTargetInfluences = source.morphTargetInfluences.slice();
    }
    if (source.morphTargetDictionary !== void 0) {
      this.morphTargetDictionary = Object.assign({}, source.morphTargetDictionary);
    }
    this.material = Array.isArray(source.material) ? source.material.slice() : source.material;
    this.geometry = source.geometry;
    return this;
  }
  updateMorphTargets() {
    const geometry = this.geometry;
    const morphAttributes = geometry.morphAttributes;
    const keys = Object.keys(morphAttributes);
    if (keys.length > 0) {
      const morphAttribute = morphAttributes[keys[0]];
      if (morphAttribute !== void 0) {
        this.morphTargetInfluences = [];
        this.morphTargetDictionary = {};
        for (let m = 0, ml = morphAttribute.length; m < ml; m++) {
          const name = morphAttribute[m].name || String(m);
          this.morphTargetInfluences.push(0);
          this.morphTargetDictionary[name] = m;
        }
      }
    }
  }
  getVertexPosition(index, target) {
    const geometry = this.geometry;
    const position = geometry.attributes.position;
    const morphPosition = geometry.morphAttributes.position;
    const morphTargetsRelative = geometry.morphTargetsRelative;
    target.fromBufferAttribute(position, index);
    const morphInfluences = this.morphTargetInfluences;
    if (morphPosition && morphInfluences) {
      _morphA.set(0, 0, 0);
      for (let i = 0, il = morphPosition.length; i < il; i++) {
        const influence = morphInfluences[i];
        const morphAttribute = morphPosition[i];
        if (influence === 0) continue;
        _tempA.fromBufferAttribute(morphAttribute, index);
        if (morphTargetsRelative) {
          _morphA.addScaledVector(_tempA, influence);
        } else {
          _morphA.addScaledVector(_tempA.sub(target), influence);
        }
      }
      target.add(_morphA);
    }
    return target;
  }
  raycast(raycaster, intersects) {
    const geometry = this.geometry;
    const material = this.material;
    const matrixWorld = this.matrixWorld;
    if (material === void 0) return;
    if (geometry.boundingSphere === null) geometry.computeBoundingSphere();
    _sphere$6.copy(geometry.boundingSphere);
    _sphere$6.applyMatrix4(matrixWorld);
    _ray$3.copy(raycaster.ray).recast(raycaster.near);
    if (_sphere$6.containsPoint(_ray$3.origin) === false) {
      if (_ray$3.intersectSphere(_sphere$6, _sphereHitAt) === null) return;
      if (_ray$3.origin.distanceToSquared(_sphereHitAt) > (raycaster.far - raycaster.near) ** 2) return;
    }
    _inverseMatrix$3.copy(matrixWorld).invert();
    _ray$3.copy(raycaster.ray).applyMatrix4(_inverseMatrix$3);
    if (geometry.boundingBox !== null) {
      if (_ray$3.intersectsBox(geometry.boundingBox) === false) return;
    }
    this._computeIntersections(raycaster, intersects, _ray$3);
  }
  _computeIntersections(raycaster, intersects, rayLocalSpace) {
    let intersection;
    const geometry = this.geometry;
    const material = this.material;
    const index = geometry.index;
    const position = geometry.attributes.position;
    const uv = geometry.attributes.uv;
    const uv1 = geometry.attributes.uv1;
    const normal = geometry.attributes.normal;
    const groups = geometry.groups;
    const drawRange = geometry.drawRange;
    if (index !== null) {
      if (Array.isArray(material)) {
        for (let i = 0, il = groups.length; i < il; i++) {
          const group = groups[i];
          const groupMaterial = material[group.materialIndex];
          const start = Math.max(group.start, drawRange.start);
          const end = Math.min(index.count, Math.min(group.start + group.count, drawRange.start + drawRange.count));
          for (let j = start, jl = end; j < jl; j += 3) {
            const a = index.getX(j);
            const b = index.getX(j + 1);
            const c = index.getX(j + 2);
            intersection = checkGeometryIntersection(this, groupMaterial, raycaster, rayLocalSpace, uv, uv1, normal, a, b, c);
            if (intersection) {
              intersection.faceIndex = Math.floor(j / 3);
              intersection.face.materialIndex = group.materialIndex;
              intersects.push(intersection);
            }
          }
        }
      } else {
        const start = Math.max(0, drawRange.start);
        const end = Math.min(index.count, drawRange.start + drawRange.count);
        for (let i = start, il = end; i < il; i += 3) {
          const a = index.getX(i);
          const b = index.getX(i + 1);
          const c = index.getX(i + 2);
          intersection = checkGeometryIntersection(this, material, raycaster, rayLocalSpace, uv, uv1, normal, a, b, c);
          if (intersection) {
            intersection.faceIndex = Math.floor(i / 3);
            intersects.push(intersection);
          }
        }
      }
    } else if (position !== void 0) {
      if (Array.isArray(material)) {
        for (let i = 0, il = groups.length; i < il; i++) {
          const group = groups[i];
          const groupMaterial = material[group.materialIndex];
          const start = Math.max(group.start, drawRange.start);
          const end = Math.min(position.count, Math.min(group.start + group.count, drawRange.start + drawRange.count));
          for (let j = start, jl = end; j < jl; j += 3) {
            const a = j;
            const b = j + 1;
            const c = j + 2;
            intersection = checkGeometryIntersection(this, groupMaterial, raycaster, rayLocalSpace, uv, uv1, normal, a, b, c);
            if (intersection) {
              intersection.faceIndex = Math.floor(j / 3);
              intersection.face.materialIndex = group.materialIndex;
              intersects.push(intersection);
            }
          }
        }
      } else {
        const start = Math.max(0, drawRange.start);
        const end = Math.min(position.count, drawRange.start + drawRange.count);
        for (let i = start, il = end; i < il; i += 3) {
          const a = i;
          const b = i + 1;
          const c = i + 2;
          intersection = checkGeometryIntersection(this, material, raycaster, rayLocalSpace, uv, uv1, normal, a, b, c);
          if (intersection) {
            intersection.faceIndex = Math.floor(i / 3);
            intersects.push(intersection);
          }
        }
      }
    }
  }
};
function checkIntersection$1(object, material, raycaster, ray, pA, pB, pC, point) {
  let intersect;
  if (material.side === BackSide) {
    intersect = ray.intersectTriangle(pC, pB, pA, true, point);
  } else {
    intersect = ray.intersectTriangle(pA, pB, pC, material.side === FrontSide, point);
  }
  if (intersect === null) return null;
  _intersectionPointWorld.copy(point);
  _intersectionPointWorld.applyMatrix4(object.matrixWorld);
  const distance = raycaster.ray.origin.distanceTo(_intersectionPointWorld);
  if (distance < raycaster.near || distance > raycaster.far) return null;
  return {
    distance,
    point: _intersectionPointWorld.clone(),
    object
  };
}
function checkGeometryIntersection(object, material, raycaster, ray, uv, uv1, normal, a, b, c) {
  object.getVertexPosition(a, _vA$1);
  object.getVertexPosition(b, _vB$1);
  object.getVertexPosition(c, _vC$1);
  const intersection = checkIntersection$1(object, material, raycaster, ray, _vA$1, _vB$1, _vC$1, _intersectionPoint);
  if (intersection) {
    const barycoord = new Vector3();
    Triangle.getBarycoord(_intersectionPoint, _vA$1, _vB$1, _vC$1, barycoord);
    if (uv) {
      intersection.uv = Triangle.getInterpolatedAttribute(uv, a, b, c, barycoord, new Vector2());
    }
    if (uv1) {
      intersection.uv1 = Triangle.getInterpolatedAttribute(uv1, a, b, c, barycoord, new Vector2());
    }
    if (normal) {
      intersection.normal = Triangle.getInterpolatedAttribute(normal, a, b, c, barycoord, new Vector3());
      if (intersection.normal.dot(ray.direction) > 0) {
        intersection.normal.multiplyScalar(-1);
      }
    }
    const face = {
      a,
      b,
      c,
      normal: new Vector3(),
      materialIndex: 0
    };
    Triangle.getNormal(_vA$1, _vB$1, _vC$1, face.normal);
    intersection.face = face;
    intersection.barycoord = barycoord;
  }
  return intersection;
}
var BoxGeometry = class _BoxGeometry extends BufferGeometry {
  constructor(width = 1, height = 1, depth = 1, widthSegments = 1, heightSegments = 1, depthSegments = 1) {
    super();
    this.type = "BoxGeometry";
    this.parameters = {
      width,
      height,
      depth,
      widthSegments,
      heightSegments,
      depthSegments
    };
    const scope = this;
    widthSegments = Math.floor(widthSegments);
    heightSegments = Math.floor(heightSegments);
    depthSegments = Math.floor(depthSegments);
    const indices = [];
    const vertices = [];
    const normals = [];
    const uvs = [];
    let numberOfVertices = 0;
    let groupStart = 0;
    buildPlane("z", "y", "x", -1, -1, depth, height, width, depthSegments, heightSegments, 0);
    buildPlane("z", "y", "x", 1, -1, depth, height, -width, depthSegments, heightSegments, 1);
    buildPlane("x", "z", "y", 1, 1, width, depth, height, widthSegments, depthSegments, 2);
    buildPlane("x", "z", "y", 1, -1, width, depth, -height, widthSegments, depthSegments, 3);
    buildPlane("x", "y", "z", 1, -1, width, height, depth, widthSegments, heightSegments, 4);
    buildPlane("x", "y", "z", -1, -1, width, height, -depth, widthSegments, heightSegments, 5);
    this.setIndex(indices);
    this.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    this.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    this.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    function buildPlane(u, v, w, udir, vdir, width2, height2, depth2, gridX, gridY, materialIndex) {
      const segmentWidth = width2 / gridX;
      const segmentHeight = height2 / gridY;
      const widthHalf = width2 / 2;
      const heightHalf = height2 / 2;
      const depthHalf = depth2 / 2;
      const gridX1 = gridX + 1;
      const gridY1 = gridY + 1;
      let vertexCounter = 0;
      let groupCount = 0;
      const vector = new Vector3();
      for (let iy = 0; iy < gridY1; iy++) {
        const y = iy * segmentHeight - heightHalf;
        for (let ix = 0; ix < gridX1; ix++) {
          const x = ix * segmentWidth - widthHalf;
          vector[u] = x * udir;
          vector[v] = y * vdir;
          vector[w] = depthHalf;
          vertices.push(vector.x, vector.y, vector.z);
          vector[u] = 0;
          vector[v] = 0;
          vector[w] = depth2 > 0 ? 1 : -1;
          normals.push(vector.x, vector.y, vector.z);
          uvs.push(ix / gridX);
          uvs.push(1 - iy / gridY);
          vertexCounter += 1;
        }
      }
      for (let iy = 0; iy < gridY; iy++) {
        for (let ix = 0; ix < gridX; ix++) {
          const a = numberOfVertices + ix + gridX1 * iy;
          const b = numberOfVertices + ix + gridX1 * (iy + 1);
          const c = numberOfVertices + (ix + 1) + gridX1 * (iy + 1);
          const d = numberOfVertices + (ix + 1) + gridX1 * iy;
          indices.push(a, b, d);
          indices.push(b, c, d);
          groupCount += 6;
        }
      }
      scope.addGroup(groupStart, groupCount, materialIndex);
      groupStart += groupCount;
      numberOfVertices += vertexCounter;
    }
  }
  copy(source) {
    super.copy(source);
    this.parameters = Object.assign({}, source.parameters);
    return this;
  }
  static fromJSON(data2) {
    return new _BoxGeometry(data2.width, data2.height, data2.depth, data2.widthSegments, data2.heightSegments, data2.depthSegments);
  }
};
function cloneUniforms(src) {
  const dst = {};
  for (const u in src) {
    dst[u] = {};
    for (const p in src[u]) {
      const property = src[u][p];
      if (property && (property.isColor || property.isMatrix3 || property.isMatrix4 || property.isVector2 || property.isVector3 || property.isVector4 || property.isTexture || property.isQuaternion)) {
        if (property.isRenderTargetTexture) {
          console.warn("UniformsUtils: Textures of render targets cannot be cloned via cloneUniforms() or mergeUniforms().");
          dst[u][p] = null;
        } else {
          dst[u][p] = property.clone();
        }
      } else if (Array.isArray(property)) {
        dst[u][p] = property.slice();
      } else {
        dst[u][p] = property;
      }
    }
  }
  return dst;
}
function mergeUniforms(uniforms) {
  const merged = {};
  for (let u = 0; u < uniforms.length; u++) {
    const tmp2 = cloneUniforms(uniforms[u]);
    for (const p in tmp2) {
      merged[p] = tmp2[p];
    }
  }
  return merged;
}
var alphahash_fragment = "#ifdef USE_ALPHAHASH\n	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;\n#endif";
var alphahash_pars_fragment = "#ifdef USE_ALPHAHASH\n	const float ALPHA_HASH_SCALE = 0.05;\n	float hash2D( vec2 value ) {\n		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );\n	}\n	float hash3D( vec3 value ) {\n		return hash2D( vec2( hash2D( value.xy ), value.z ) );\n	}\n	float getAlphaHashThreshold( vec3 position ) {\n		float maxDeriv = max(\n			length( dFdx( position.xyz ) ),\n			length( dFdy( position.xyz ) )\n		);\n		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );\n		vec2 pixScales = vec2(\n			exp2( floor( log2( pixScale ) ) ),\n			exp2( ceil( log2( pixScale ) ) )\n		);\n		vec2 alpha = vec2(\n			hash3D( floor( pixScales.x * position.xyz ) ),\n			hash3D( floor( pixScales.y * position.xyz ) )\n		);\n		float lerpFactor = fract( log2( pixScale ) );\n		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;\n		float a = min( lerpFactor, 1.0 - lerpFactor );\n		vec3 cases = vec3(\n			x * x / ( 2.0 * a * ( 1.0 - a ) ),\n			( x - 0.5 * a ) / ( 1.0 - a ),\n			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )\n		);\n		float threshold = ( x < ( 1.0 - a ) )\n			? ( ( x < a ) ? cases.x : cases.y )\n			: cases.z;\n		return clamp( threshold , 1.0e-6, 1.0 );\n	}\n#endif";
var alphamap_fragment = "#ifdef USE_ALPHAMAP\n	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;\n#endif";
var alphamap_pars_fragment = "#ifdef USE_ALPHAMAP\n	uniform sampler2D alphaMap;\n#endif";
var alphatest_fragment = "#ifdef USE_ALPHATEST\n	#ifdef ALPHA_TO_COVERAGE\n	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );\n	if ( diffuseColor.a == 0.0 ) discard;\n	#else\n	if ( diffuseColor.a < alphaTest ) discard;\n	#endif\n#endif";
var alphatest_pars_fragment = "#ifdef USE_ALPHATEST\n	uniform float alphaTest;\n#endif";
var aomap_fragment = "#ifdef USE_AOMAP\n	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;\n	reflectedLight.indirectDiffuse *= ambientOcclusion;\n	#if defined( USE_CLEARCOAT ) \n		clearcoatSpecularIndirect *= ambientOcclusion;\n	#endif\n	#if defined( USE_SHEEN ) \n		sheenSpecularIndirect *= ambientOcclusion;\n	#endif\n	#if defined( USE_ENVMAP ) && defined( STANDARD )\n		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );\n		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );\n	#endif\n#endif";
var aomap_pars_fragment = "#ifdef USE_AOMAP\n	uniform sampler2D aoMap;\n	uniform float aoMapIntensity;\n#endif";
var batching_pars_vertex = "#ifdef USE_BATCHING\n	#if ! defined( GL_ANGLE_multi_draw )\n	#define gl_DrawID _gl_DrawID\n	uniform int _gl_DrawID;\n	#endif\n	uniform highp sampler2D batchingTexture;\n	uniform highp usampler2D batchingIdTexture;\n	mat4 getBatchingMatrix( const in float i ) {\n		int size = textureSize( batchingTexture, 0 ).x;\n		int j = int( i ) * 4;\n		int x = j % size;\n		int y = j / size;\n		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );\n		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );\n		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );\n		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );\n		return mat4( v1, v2, v3, v4 );\n	}\n	float getIndirectIndex( const in int i ) {\n		int size = textureSize( batchingIdTexture, 0 ).x;\n		int x = i % size;\n		int y = i / size;\n		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );\n	}\n#endif\n#ifdef USE_BATCHING_COLOR\n	uniform sampler2D batchingColorTexture;\n	vec3 getBatchingColor( const in float i ) {\n		int size = textureSize( batchingColorTexture, 0 ).x;\n		int j = int( i );\n		int x = j % size;\n		int y = j / size;\n		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;\n	}\n#endif";
var batching_vertex = "#ifdef USE_BATCHING\n	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );\n#endif";
var begin_vertex = "vec3 transformed = vec3( position );\n#ifdef USE_ALPHAHASH\n	vPosition = vec3( position );\n#endif";
var beginnormal_vertex = "vec3 objectNormal = vec3( normal );\n#ifdef USE_TANGENT\n	vec3 objectTangent = vec3( tangent.xyz );\n#endif";
var bsdfs = "float G_BlinnPhong_Implicit( ) {\n	return 0.25;\n}\nfloat D_BlinnPhong( const in float shininess, const in float dotNH ) {\n	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );\n}\nvec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {\n	vec3 halfDir = normalize( lightDir + viewDir );\n	float dotNH = saturate( dot( normal, halfDir ) );\n	float dotVH = saturate( dot( viewDir, halfDir ) );\n	vec3 F = F_Schlick( specularColor, 1.0, dotVH );\n	float G = G_BlinnPhong_Implicit( );\n	float D = D_BlinnPhong( shininess, dotNH );\n	return F * ( G * D );\n} // validated";
var iridescence_fragment = "#ifdef USE_IRIDESCENCE\n	const mat3 XYZ_TO_REC709 = mat3(\n		 3.2404542, -0.9692660,  0.0556434,\n		-1.5371385,  1.8760108, -0.2040259,\n		-0.4985314,  0.0415560,  1.0572252\n	);\n	vec3 Fresnel0ToIor( vec3 fresnel0 ) {\n		vec3 sqrtF0 = sqrt( fresnel0 );\n		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );\n	}\n	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {\n		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );\n	}\n	float IorToFresnel0( float transmittedIor, float incidentIor ) {\n		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));\n	}\n	vec3 evalSensitivity( float OPD, vec3 shift ) {\n		float phase = 2.0 * PI * OPD * 1.0e-9;\n		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );\n		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );\n		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );\n		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );\n		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );\n		xyz /= 1.0685e-7;\n		vec3 rgb = XYZ_TO_REC709 * xyz;\n		return rgb;\n	}\n	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {\n		vec3 I;\n		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );\n		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );\n		float cosTheta2Sq = 1.0 - sinTheta2Sq;\n		if ( cosTheta2Sq < 0.0 ) {\n			return vec3( 1.0 );\n		}\n		float cosTheta2 = sqrt( cosTheta2Sq );\n		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );\n		float R12 = F_Schlick( R0, 1.0, cosTheta1 );\n		float T121 = 1.0 - R12;\n		float phi12 = 0.0;\n		if ( iridescenceIOR < outsideIOR ) phi12 = PI;\n		float phi21 = PI - phi12;\n		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );\n		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );\n		vec3 phi23 = vec3( 0.0 );\n		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;\n		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;\n		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;\n		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;\n		vec3 phi = vec3( phi21 ) + phi23;\n		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );\n		vec3 r123 = sqrt( R123 );\n		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );\n		vec3 C0 = R12 + Rs;\n		I = C0;\n		vec3 Cm = Rs - T121;\n		for ( int m = 1; m <= 2; ++ m ) {\n			Cm *= r123;\n			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );\n			I += Cm * Sm;\n		}\n		return max( I, vec3( 0.0 ) );\n	}\n#endif";
var bumpmap_pars_fragment = "#ifdef USE_BUMPMAP\n	uniform sampler2D bumpMap;\n	uniform float bumpScale;\n	vec2 dHdxy_fwd() {\n		vec2 dSTdx = dFdx( vBumpMapUv );\n		vec2 dSTdy = dFdy( vBumpMapUv );\n		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;\n		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;\n		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;\n		return vec2( dBx, dBy );\n	}\n	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {\n		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );\n		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );\n		vec3 vN = surf_norm;\n		vec3 R1 = cross( vSigmaY, vN );\n		vec3 R2 = cross( vN, vSigmaX );\n		float fDet = dot( vSigmaX, R1 ) * faceDirection;\n		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );\n		return normalize( abs( fDet ) * surf_norm - vGrad );\n	}\n#endif";
var clipping_planes_fragment = "#if NUM_CLIPPING_PLANES > 0\n	vec4 plane;\n	#ifdef ALPHA_TO_COVERAGE\n		float distanceToPlane, distanceGradient;\n		float clipOpacity = 1.0;\n		#pragma unroll_loop_start\n		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {\n			plane = clippingPlanes[ i ];\n			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;\n			distanceGradient = fwidth( distanceToPlane ) / 2.0;\n			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );\n			if ( clipOpacity == 0.0 ) discard;\n		}\n		#pragma unroll_loop_end\n		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES\n			float unionClipOpacity = 1.0;\n			#pragma unroll_loop_start\n			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {\n				plane = clippingPlanes[ i ];\n				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;\n				distanceGradient = fwidth( distanceToPlane ) / 2.0;\n				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );\n			}\n			#pragma unroll_loop_end\n			clipOpacity *= 1.0 - unionClipOpacity;\n		#endif\n		diffuseColor.a *= clipOpacity;\n		if ( diffuseColor.a == 0.0 ) discard;\n	#else\n		#pragma unroll_loop_start\n		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {\n			plane = clippingPlanes[ i ];\n			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;\n		}\n		#pragma unroll_loop_end\n		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES\n			bool clipped = true;\n			#pragma unroll_loop_start\n			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {\n				plane = clippingPlanes[ i ];\n				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;\n			}\n			#pragma unroll_loop_end\n			if ( clipped ) discard;\n		#endif\n	#endif\n#endif";
var clipping_planes_pars_fragment = "#if NUM_CLIPPING_PLANES > 0\n	varying vec3 vClipPosition;\n	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];\n#endif";
var clipping_planes_pars_vertex = "#if NUM_CLIPPING_PLANES > 0\n	varying vec3 vClipPosition;\n#endif";
var clipping_planes_vertex = "#if NUM_CLIPPING_PLANES > 0\n	vClipPosition = - mvPosition.xyz;\n#endif";
var color_fragment = "#if defined( USE_COLOR_ALPHA )\n	diffuseColor *= vColor;\n#elif defined( USE_COLOR )\n	diffuseColor.rgb *= vColor;\n#endif";
var color_pars_fragment = "#if defined( USE_COLOR_ALPHA )\n	varying vec4 vColor;\n#elif defined( USE_COLOR )\n	varying vec3 vColor;\n#endif";
var color_pars_vertex = "#if defined( USE_COLOR_ALPHA )\n	varying vec4 vColor;\n#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )\n	varying vec3 vColor;\n#endif";
var color_vertex = "#if defined( USE_COLOR_ALPHA )\n	vColor = vec4( 1.0 );\n#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )\n	vColor = vec3( 1.0 );\n#endif\n#ifdef USE_COLOR\n	vColor *= color;\n#endif\n#ifdef USE_INSTANCING_COLOR\n	vColor.xyz *= instanceColor.xyz;\n#endif\n#ifdef USE_BATCHING_COLOR\n	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );\n	vColor.xyz *= batchingColor.xyz;\n#endif";
var common = "#define PI 3.141592653589793\n#define PI2 6.283185307179586\n#define PI_HALF 1.5707963267948966\n#define RECIPROCAL_PI 0.3183098861837907\n#define RECIPROCAL_PI2 0.15915494309189535\n#define EPSILON 1e-6\n#ifndef saturate\n#define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\n#define whiteComplement( a ) ( 1.0 - saturate( a ) )\nfloat pow2( const in float x ) { return x*x; }\nvec3 pow2( const in vec3 x ) { return x*x; }\nfloat pow3( const in float x ) { return x*x*x; }\nfloat pow4( const in float x ) { float x2 = x*x; return x2*x2; }\nfloat max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }\nfloat average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }\nhighp float rand( const in vec2 uv ) {\n	const highp float a = 12.9898, b = 78.233, c = 43758.5453;\n	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );\n	return fract( sin( sn ) * c );\n}\n#ifdef HIGH_PRECISION\n	float precisionSafeLength( vec3 v ) { return length( v ); }\n#else\n	float precisionSafeLength( vec3 v ) {\n		float maxComponent = max3( abs( v ) );\n		return length( v / maxComponent ) * maxComponent;\n	}\n#endif\nstruct IncidentLight {\n	vec3 color;\n	vec3 direction;\n	bool visible;\n};\nstruct ReflectedLight {\n	vec3 directDiffuse;\n	vec3 directSpecular;\n	vec3 indirectDiffuse;\n	vec3 indirectSpecular;\n};\n#ifdef USE_ALPHAHASH\n	varying vec3 vPosition;\n#endif\nvec3 transformDirection( in vec3 dir, in mat4 matrix ) {\n	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );\n}\nvec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {\n	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );\n}\nmat3 transposeMat3( const in mat3 m ) {\n	mat3 tmp;\n	tmp[ 0 ] = vec3( m[ 0 ].x, m[ 1 ].x, m[ 2 ].x );\n	tmp[ 1 ] = vec3( m[ 0 ].y, m[ 1 ].y, m[ 2 ].y );\n	tmp[ 2 ] = vec3( m[ 0 ].z, m[ 1 ].z, m[ 2 ].z );\n	return tmp;\n}\nbool isPerspectiveMatrix( mat4 m ) {\n	return m[ 2 ][ 3 ] == - 1.0;\n}\nvec2 equirectUv( in vec3 dir ) {\n	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;\n	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;\n	return vec2( u, v );\n}\nvec3 BRDF_Lambert( const in vec3 diffuseColor ) {\n	return RECIPROCAL_PI * diffuseColor;\n}\nvec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {\n	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n}\nfloat F_Schlick( const in float f0, const in float f90, const in float dotVH ) {\n	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );\n	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );\n} // validated";
var cube_uv_reflection_fragment = "#ifdef ENVMAP_TYPE_CUBE_UV\n	#define cubeUV_minMipLevel 4.0\n	#define cubeUV_minTileSize 16.0\n	float getFace( vec3 direction ) {\n		vec3 absDirection = abs( direction );\n		float face = - 1.0;\n		if ( absDirection.x > absDirection.z ) {\n			if ( absDirection.x > absDirection.y )\n				face = direction.x > 0.0 ? 0.0 : 3.0;\n			else\n				face = direction.y > 0.0 ? 1.0 : 4.0;\n		} else {\n			if ( absDirection.z > absDirection.y )\n				face = direction.z > 0.0 ? 2.0 : 5.0;\n			else\n				face = direction.y > 0.0 ? 1.0 : 4.0;\n		}\n		return face;\n	}\n	vec2 getUV( vec3 direction, float face ) {\n		vec2 uv;\n		if ( face == 0.0 ) {\n			uv = vec2( direction.z, direction.y ) / abs( direction.x );\n		} else if ( face == 1.0 ) {\n			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );\n		} else if ( face == 2.0 ) {\n			uv = vec2( - direction.x, direction.y ) / abs( direction.z );\n		} else if ( face == 3.0 ) {\n			uv = vec2( - direction.z, direction.y ) / abs( direction.x );\n		} else if ( face == 4.0 ) {\n			uv = vec2( - direction.x, direction.z ) / abs( direction.y );\n		} else {\n			uv = vec2( direction.x, direction.y ) / abs( direction.z );\n		}\n		return 0.5 * ( uv + 1.0 );\n	}\n	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {\n		float face = getFace( direction );\n		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );\n		mipInt = max( mipInt, cubeUV_minMipLevel );\n		float faceSize = exp2( mipInt );\n		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;\n		if ( face > 2.0 ) {\n			uv.y += faceSize;\n			face -= 3.0;\n		}\n		uv.x += face * faceSize;\n		uv.x += filterInt * 3.0 * cubeUV_minTileSize;\n		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );\n		uv.x *= CUBEUV_TEXEL_WIDTH;\n		uv.y *= CUBEUV_TEXEL_HEIGHT;\n		#ifdef texture2DGradEXT\n			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;\n		#else\n			return texture2D( envMap, uv ).rgb;\n		#endif\n	}\n	#define cubeUV_r0 1.0\n	#define cubeUV_m0 - 2.0\n	#define cubeUV_r1 0.8\n	#define cubeUV_m1 - 1.0\n	#define cubeUV_r4 0.4\n	#define cubeUV_m4 2.0\n	#define cubeUV_r5 0.305\n	#define cubeUV_m5 3.0\n	#define cubeUV_r6 0.21\n	#define cubeUV_m6 4.0\n	float roughnessToMip( float roughness ) {\n		float mip = 0.0;\n		if ( roughness >= cubeUV_r1 ) {\n			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;\n		} else if ( roughness >= cubeUV_r4 ) {\n			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;\n		} else if ( roughness >= cubeUV_r5 ) {\n			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;\n		} else if ( roughness >= cubeUV_r6 ) {\n			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;\n		} else {\n			mip = - 2.0 * log2( 1.16 * roughness );		}\n		return mip;\n	}\n	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {\n		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );\n		float mipF = fract( mip );\n		float mipInt = floor( mip );\n		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );\n		if ( mipF == 0.0 ) {\n			return vec4( color0, 1.0 );\n		} else {\n			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );\n			return vec4( mix( color0, color1, mipF ), 1.0 );\n		}\n	}\n#endif";
var defaultnormal_vertex = "vec3 transformedNormal = objectNormal;\n#ifdef USE_TANGENT\n	vec3 transformedTangent = objectTangent;\n#endif\n#ifdef USE_BATCHING\n	mat3 bm = mat3( batchingMatrix );\n	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );\n	transformedNormal = bm * transformedNormal;\n	#ifdef USE_TANGENT\n		transformedTangent = bm * transformedTangent;\n	#endif\n#endif\n#ifdef USE_INSTANCING\n	mat3 im = mat3( instanceMatrix );\n	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );\n	transformedNormal = im * transformedNormal;\n	#ifdef USE_TANGENT\n		transformedTangent = im * transformedTangent;\n	#endif\n#endif\ntransformedNormal = normalMatrix * transformedNormal;\n#ifdef FLIP_SIDED\n	transformedNormal = - transformedNormal;\n#endif\n#ifdef USE_TANGENT\n	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;\n	#ifdef FLIP_SIDED\n		transformedTangent = - transformedTangent;\n	#endif\n#endif";
var displacementmap_pars_vertex = "#ifdef USE_DISPLACEMENTMAP\n	uniform sampler2D displacementMap;\n	uniform float displacementScale;\n	uniform float displacementBias;\n#endif";
var displacementmap_vertex = "#ifdef USE_DISPLACEMENTMAP\n	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );\n#endif";
var emissivemap_fragment = "#ifdef USE_EMISSIVEMAP\n	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );\n	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE\n		emissiveColor = sRGBTransferEOTF( emissiveColor );\n	#endif\n	totalEmissiveRadiance *= emissiveColor.rgb;\n#endif";
var emissivemap_pars_fragment = "#ifdef USE_EMISSIVEMAP\n	uniform sampler2D emissiveMap;\n#endif";
var colorspace_fragment = "gl_FragColor = linearToOutputTexel( gl_FragColor );";
var colorspace_pars_fragment = "vec4 LinearTransferOETF( in vec4 value ) {\n	return value;\n}\nvec4 sRGBTransferEOTF( in vec4 value ) {\n	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );\n}\nvec4 sRGBTransferOETF( in vec4 value ) {\n	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );\n}";
var envmap_fragment = "#ifdef USE_ENVMAP\n	#ifdef ENV_WORLDPOS\n		vec3 cameraToFrag;\n		if ( isOrthographic ) {\n			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );\n		} else {\n			cameraToFrag = normalize( vWorldPosition - cameraPosition );\n		}\n		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );\n		#ifdef ENVMAP_MODE_REFLECTION\n			vec3 reflectVec = reflect( cameraToFrag, worldNormal );\n		#else\n			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );\n		#endif\n	#else\n		vec3 reflectVec = vReflect;\n	#endif\n	#ifdef ENVMAP_TYPE_CUBE\n		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );\n	#else\n		vec4 envColor = vec4( 0.0 );\n	#endif\n	#ifdef ENVMAP_BLENDING_MULTIPLY\n		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );\n	#elif defined( ENVMAP_BLENDING_MIX )\n		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );\n	#elif defined( ENVMAP_BLENDING_ADD )\n		outgoingLight += envColor.xyz * specularStrength * reflectivity;\n	#endif\n#endif";
var envmap_common_pars_fragment = "#ifdef USE_ENVMAP\n	uniform float envMapIntensity;\n	uniform float flipEnvMap;\n	uniform mat3 envMapRotation;\n	#ifdef ENVMAP_TYPE_CUBE\n		uniform samplerCube envMap;\n	#else\n		uniform sampler2D envMap;\n	#endif\n	\n#endif";
var envmap_pars_fragment = "#ifdef USE_ENVMAP\n	uniform float reflectivity;\n	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )\n		#define ENV_WORLDPOS\n	#endif\n	#ifdef ENV_WORLDPOS\n		varying vec3 vWorldPosition;\n		uniform float refractionRatio;\n	#else\n		varying vec3 vReflect;\n	#endif\n#endif";
var envmap_pars_vertex = "#ifdef USE_ENVMAP\n	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )\n		#define ENV_WORLDPOS\n	#endif\n	#ifdef ENV_WORLDPOS\n		\n		varying vec3 vWorldPosition;\n	#else\n		varying vec3 vReflect;\n		uniform float refractionRatio;\n	#endif\n#endif";
var envmap_vertex = "#ifdef USE_ENVMAP\n	#ifdef ENV_WORLDPOS\n		vWorldPosition = worldPosition.xyz;\n	#else\n		vec3 cameraToVertex;\n		if ( isOrthographic ) {\n			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );\n		} else {\n			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );\n		}\n		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );\n		#ifdef ENVMAP_MODE_REFLECTION\n			vReflect = reflect( cameraToVertex, worldNormal );\n		#else\n			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );\n		#endif\n	#endif\n#endif";
var fog_vertex = "#ifdef USE_FOG\n	vFogDepth = - mvPosition.z;\n#endif";
var fog_pars_vertex = "#ifdef USE_FOG\n	varying float vFogDepth;\n#endif";
var fog_fragment = "#ifdef USE_FOG\n	#ifdef FOG_EXP2\n		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );\n	#else\n		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );\n	#endif\n	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );\n#endif";
var fog_pars_fragment = "#ifdef USE_FOG\n	uniform vec3 fogColor;\n	varying float vFogDepth;\n	#ifdef FOG_EXP2\n		uniform float fogDensity;\n	#else\n		uniform float fogNear;\n		uniform float fogFar;\n	#endif\n#endif";
var gradientmap_pars_fragment = "#ifdef USE_GRADIENTMAP\n	uniform sampler2D gradientMap;\n#endif\nvec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {\n	float dotNL = dot( normal, lightDirection );\n	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );\n	#ifdef USE_GRADIENTMAP\n		return vec3( texture2D( gradientMap, coord ).r );\n	#else\n		vec2 fw = fwidth( coord ) * 0.5;\n		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );\n	#endif\n}";
var lightmap_pars_fragment = "#ifdef USE_LIGHTMAP\n	uniform sampler2D lightMap;\n	uniform float lightMapIntensity;\n#endif";
var lights_lambert_fragment = "LambertMaterial material;\nmaterial.diffuseColor = diffuseColor.rgb;\nmaterial.specularStrength = specularStrength;";
var lights_lambert_pars_fragment = "varying vec3 vViewPosition;\nstruct LambertMaterial {\n	vec3 diffuseColor;\n	float specularStrength;\n};\nvoid RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {\n	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n	vec3 irradiance = dotNL * directLight.color;\n	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {\n	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\n#define RE_Direct				RE_Direct_Lambert\n#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert";
var lights_pars_begin = "uniform bool receiveShadow;\nuniform vec3 ambientLightColor;\n#if defined( USE_LIGHT_PROBES )\n	uniform vec3 lightProbe[ 9 ];\n#endif\nvec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {\n	float x = normal.x, y = normal.y, z = normal.z;\n	vec3 result = shCoefficients[ 0 ] * 0.886227;\n	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;\n	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;\n	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;\n	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;\n	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;\n	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );\n	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;\n	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );\n	return result;\n}\nvec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {\n	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );\n	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );\n	return irradiance;\n}\nvec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {\n	vec3 irradiance = ambientLightColor;\n	return irradiance;\n}\nfloat getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {\n	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );\n	if ( cutoffDistance > 0.0 ) {\n		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );\n	}\n	return distanceFalloff;\n}\nfloat getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {\n	return smoothstep( coneCosine, penumbraCosine, angleCosine );\n}\n#if NUM_DIR_LIGHTS > 0\n	struct DirectionalLight {\n		vec3 direction;\n		vec3 color;\n	};\n	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];\n	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {\n		light.color = directionalLight.color;\n		light.direction = directionalLight.direction;\n		light.visible = true;\n	}\n#endif\n#if NUM_POINT_LIGHTS > 0\n	struct PointLight {\n		vec3 position;\n		vec3 color;\n		float distance;\n		float decay;\n	};\n	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];\n	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {\n		vec3 lVector = pointLight.position - geometryPosition;\n		light.direction = normalize( lVector );\n		float lightDistance = length( lVector );\n		light.color = pointLight.color;\n		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );\n		light.visible = ( light.color != vec3( 0.0 ) );\n	}\n#endif\n#if NUM_SPOT_LIGHTS > 0\n	struct SpotLight {\n		vec3 position;\n		vec3 direction;\n		vec3 color;\n		float distance;\n		float decay;\n		float coneCos;\n		float penumbraCos;\n	};\n	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];\n	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {\n		vec3 lVector = spotLight.position - geometryPosition;\n		light.direction = normalize( lVector );\n		float angleCos = dot( light.direction, spotLight.direction );\n		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );\n		if ( spotAttenuation > 0.0 ) {\n			float lightDistance = length( lVector );\n			light.color = spotLight.color * spotAttenuation;\n			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );\n			light.visible = ( light.color != vec3( 0.0 ) );\n		} else {\n			light.color = vec3( 0.0 );\n			light.visible = false;\n		}\n	}\n#endif\n#if NUM_RECT_AREA_LIGHTS > 0\n	struct RectAreaLight {\n		vec3 color;\n		vec3 position;\n		vec3 halfWidth;\n		vec3 halfHeight;\n	};\n	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;\n	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];\n#endif\n#if NUM_HEMI_LIGHTS > 0\n	struct HemisphereLight {\n		vec3 direction;\n		vec3 skyColor;\n		vec3 groundColor;\n	};\n	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];\n	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {\n		float dotNL = dot( normal, hemiLight.direction );\n		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;\n		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );\n		return irradiance;\n	}\n#endif";
var envmap_physical_pars_fragment = "#ifdef USE_ENVMAP\n	vec3 getIBLIrradiance( const in vec3 normal ) {\n		#ifdef ENVMAP_TYPE_CUBE_UV\n			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );\n			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );\n			return PI * envMapColor.rgb * envMapIntensity;\n		#else\n			return vec3( 0.0 );\n		#endif\n	}\n	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {\n		#ifdef ENVMAP_TYPE_CUBE_UV\n			vec3 reflectVec = reflect( - viewDir, normal );\n			reflectVec = normalize( mix( reflectVec, normal, roughness * roughness) );\n			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );\n			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );\n			return envMapColor.rgb * envMapIntensity;\n		#else\n			return vec3( 0.0 );\n		#endif\n	}\n	#ifdef USE_ANISOTROPY\n		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {\n			#ifdef ENVMAP_TYPE_CUBE_UV\n				vec3 bentNormal = cross( bitangent, viewDir );\n				bentNormal = normalize( cross( bentNormal, bitangent ) );\n				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );\n				return getIBLRadiance( viewDir, bentNormal, roughness );\n			#else\n				return vec3( 0.0 );\n			#endif\n		}\n	#endif\n#endif";
var lights_toon_fragment = "ToonMaterial material;\nmaterial.diffuseColor = diffuseColor.rgb;";
var lights_toon_pars_fragment = "varying vec3 vViewPosition;\nstruct ToonMaterial {\n	vec3 diffuseColor;\n};\nvoid RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {\n	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;\n	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {\n	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\n#define RE_Direct				RE_Direct_Toon\n#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon";
var lights_phong_fragment = "BlinnPhongMaterial material;\nmaterial.diffuseColor = diffuseColor.rgb;\nmaterial.specularColor = specular;\nmaterial.specularShininess = shininess;\nmaterial.specularStrength = specularStrength;";
var lights_phong_pars_fragment = "varying vec3 vViewPosition;\nstruct BlinnPhongMaterial {\n	vec3 diffuseColor;\n	vec3 specularColor;\n	float specularShininess;\n	float specularStrength;\n};\nvoid RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {\n	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n	vec3 irradiance = dotNL * directLight.color;\n	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;\n}\nvoid RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {\n	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\n#define RE_Direct				RE_Direct_BlinnPhong\n#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong";
var lights_physical_fragment = "PhysicalMaterial material;\nmaterial.diffuseColor = diffuseColor.rgb * ( 1.0 - metalnessFactor );\nvec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );\nfloat geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );\nmaterial.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;\nmaterial.roughness = min( material.roughness, 1.0 );\n#ifdef IOR\n	material.ior = ior;\n	#ifdef USE_SPECULAR\n		float specularIntensityFactor = specularIntensity;\n		vec3 specularColorFactor = specularColor;\n		#ifdef USE_SPECULAR_COLORMAP\n			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;\n		#endif\n		#ifdef USE_SPECULAR_INTENSITYMAP\n			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;\n		#endif\n		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );\n	#else\n		float specularIntensityFactor = 1.0;\n		vec3 specularColorFactor = vec3( 1.0 );\n		material.specularF90 = 1.0;\n	#endif\n	material.specularColor = mix( min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor, diffuseColor.rgb, metalnessFactor );\n#else\n	material.specularColor = mix( vec3( 0.04 ), diffuseColor.rgb, metalnessFactor );\n	material.specularF90 = 1.0;\n#endif\n#ifdef USE_CLEARCOAT\n	material.clearcoat = clearcoat;\n	material.clearcoatRoughness = clearcoatRoughness;\n	material.clearcoatF0 = vec3( 0.04 );\n	material.clearcoatF90 = 1.0;\n	#ifdef USE_CLEARCOATMAP\n		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;\n	#endif\n	#ifdef USE_CLEARCOAT_ROUGHNESSMAP\n		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;\n	#endif\n	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );\n	material.clearcoatRoughness += geometryRoughness;\n	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );\n#endif\n#ifdef USE_DISPERSION\n	material.dispersion = dispersion;\n#endif\n#ifdef USE_IRIDESCENCE\n	material.iridescence = iridescence;\n	material.iridescenceIOR = iridescenceIOR;\n	#ifdef USE_IRIDESCENCEMAP\n		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;\n	#endif\n	#ifdef USE_IRIDESCENCE_THICKNESSMAP\n		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;\n	#else\n		material.iridescenceThickness = iridescenceThicknessMaximum;\n	#endif\n#endif\n#ifdef USE_SHEEN\n	material.sheenColor = sheenColor;\n	#ifdef USE_SHEEN_COLORMAP\n		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;\n	#endif\n	material.sheenRoughness = clamp( sheenRoughness, 0.07, 1.0 );\n	#ifdef USE_SHEEN_ROUGHNESSMAP\n		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;\n	#endif\n#endif\n#ifdef USE_ANISOTROPY\n	#ifdef USE_ANISOTROPYMAP\n		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );\n		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;\n		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;\n	#else\n		vec2 anisotropyV = anisotropyVector;\n	#endif\n	material.anisotropy = length( anisotropyV );\n	if( material.anisotropy == 0.0 ) {\n		anisotropyV = vec2( 1.0, 0.0 );\n	} else {\n		anisotropyV /= material.anisotropy;\n		material.anisotropy = saturate( material.anisotropy );\n	}\n	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );\n	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;\n	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;\n#endif";
var lights_physical_pars_fragment = "struct PhysicalMaterial {\n	vec3 diffuseColor;\n	float roughness;\n	vec3 specularColor;\n	float specularF90;\n	float dispersion;\n	#ifdef USE_CLEARCOAT\n		float clearcoat;\n		float clearcoatRoughness;\n		vec3 clearcoatF0;\n		float clearcoatF90;\n	#endif\n	#ifdef USE_IRIDESCENCE\n		float iridescence;\n		float iridescenceIOR;\n		float iridescenceThickness;\n		vec3 iridescenceFresnel;\n		vec3 iridescenceF0;\n	#endif\n	#ifdef USE_SHEEN\n		vec3 sheenColor;\n		float sheenRoughness;\n	#endif\n	#ifdef IOR\n		float ior;\n	#endif\n	#ifdef USE_TRANSMISSION\n		float transmission;\n		float transmissionAlpha;\n		float thickness;\n		float attenuationDistance;\n		vec3 attenuationColor;\n	#endif\n	#ifdef USE_ANISOTROPY\n		float anisotropy;\n		float alphaT;\n		vec3 anisotropyT;\n		vec3 anisotropyB;\n	#endif\n};\nvec3 clearcoatSpecularDirect = vec3( 0.0 );\nvec3 clearcoatSpecularIndirect = vec3( 0.0 );\nvec3 sheenSpecularDirect = vec3( 0.0 );\nvec3 sheenSpecularIndirect = vec3(0.0 );\nvec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {\n    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );\n    float x2 = x * x;\n    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );\n    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );\n}\nfloat V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {\n	float a2 = pow2( alpha );\n	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );\n	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );\n	return 0.5 / max( gv + gl, EPSILON );\n}\nfloat D_GGX( const in float alpha, const in float dotNH ) {\n	float a2 = pow2( alpha );\n	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;\n	return RECIPROCAL_PI * a2 / pow2( denom );\n}\n#ifdef USE_ANISOTROPY\n	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {\n		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );\n		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );\n		float v = 0.5 / ( gv + gl );\n		return saturate(v);\n	}\n	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {\n		float a2 = alphaT * alphaB;\n		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );\n		highp float v2 = dot( v, v );\n		float w2 = a2 / v2;\n		return RECIPROCAL_PI * a2 * pow2 ( w2 );\n	}\n#endif\n#ifdef USE_CLEARCOAT\n	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {\n		vec3 f0 = material.clearcoatF0;\n		float f90 = material.clearcoatF90;\n		float roughness = material.clearcoatRoughness;\n		float alpha = pow2( roughness );\n		vec3 halfDir = normalize( lightDir + viewDir );\n		float dotNL = saturate( dot( normal, lightDir ) );\n		float dotNV = saturate( dot( normal, viewDir ) );\n		float dotNH = saturate( dot( normal, halfDir ) );\n		float dotVH = saturate( dot( viewDir, halfDir ) );\n		vec3 F = F_Schlick( f0, f90, dotVH );\n		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );\n		float D = D_GGX( alpha, dotNH );\n		return F * ( V * D );\n	}\n#endif\nvec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {\n	vec3 f0 = material.specularColor;\n	float f90 = material.specularF90;\n	float roughness = material.roughness;\n	float alpha = pow2( roughness );\n	vec3 halfDir = normalize( lightDir + viewDir );\n	float dotNL = saturate( dot( normal, lightDir ) );\n	float dotNV = saturate( dot( normal, viewDir ) );\n	float dotNH = saturate( dot( normal, halfDir ) );\n	float dotVH = saturate( dot( viewDir, halfDir ) );\n	vec3 F = F_Schlick( f0, f90, dotVH );\n	#ifdef USE_IRIDESCENCE\n		F = mix( F, material.iridescenceFresnel, material.iridescence );\n	#endif\n	#ifdef USE_ANISOTROPY\n		float dotTL = dot( material.anisotropyT, lightDir );\n		float dotTV = dot( material.anisotropyT, viewDir );\n		float dotTH = dot( material.anisotropyT, halfDir );\n		float dotBL = dot( material.anisotropyB, lightDir );\n		float dotBV = dot( material.anisotropyB, viewDir );\n		float dotBH = dot( material.anisotropyB, halfDir );\n		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );\n		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );\n	#else\n		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );\n		float D = D_GGX( alpha, dotNH );\n	#endif\n	return F * ( V * D );\n}\nvec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {\n	const float LUT_SIZE = 64.0;\n	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;\n	const float LUT_BIAS = 0.5 / LUT_SIZE;\n	float dotNV = saturate( dot( N, V ) );\n	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );\n	uv = uv * LUT_SCALE + LUT_BIAS;\n	return uv;\n}\nfloat LTC_ClippedSphereFormFactor( const in vec3 f ) {\n	float l = length( f );\n	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );\n}\nvec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {\n	float x = dot( v1, v2 );\n	float y = abs( x );\n	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;\n	float b = 3.4175940 + ( 4.1616724 + y ) * y;\n	float v = a / b;\n	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;\n	return cross( v1, v2 ) * theta_sintheta;\n}\nvec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {\n	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];\n	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];\n	vec3 lightNormal = cross( v1, v2 );\n	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );\n	vec3 T1, T2;\n	T1 = normalize( V - N * dot( V, N ) );\n	T2 = - cross( N, T1 );\n	mat3 mat = mInv * transposeMat3( mat3( T1, T2, N ) );\n	vec3 coords[ 4 ];\n	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );\n	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );\n	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );\n	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );\n	coords[ 0 ] = normalize( coords[ 0 ] );\n	coords[ 1 ] = normalize( coords[ 1 ] );\n	coords[ 2 ] = normalize( coords[ 2 ] );\n	coords[ 3 ] = normalize( coords[ 3 ] );\n	vec3 vectorFormFactor = vec3( 0.0 );\n	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );\n	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );\n	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );\n	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );\n	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );\n	return vec3( result );\n}\n#if defined( USE_SHEEN )\nfloat D_Charlie( float roughness, float dotNH ) {\n	float alpha = pow2( roughness );\n	float invAlpha = 1.0 / alpha;\n	float cos2h = dotNH * dotNH;\n	float sin2h = max( 1.0 - cos2h, 0.0078125 );\n	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );\n}\nfloat V_Neubelt( float dotNV, float dotNL ) {\n	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );\n}\nvec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {\n	vec3 halfDir = normalize( lightDir + viewDir );\n	float dotNL = saturate( dot( normal, lightDir ) );\n	float dotNV = saturate( dot( normal, viewDir ) );\n	float dotNH = saturate( dot( normal, halfDir ) );\n	float D = D_Charlie( sheenRoughness, dotNH );\n	float V = V_Neubelt( dotNV, dotNL );\n	return sheenColor * ( D * V );\n}\n#endif\nfloat IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {\n	float dotNV = saturate( dot( normal, viewDir ) );\n	float r2 = roughness * roughness;\n	float a = roughness < 0.25 ? -339.2 * r2 + 161.4 * roughness - 25.9 : -8.48 * r2 + 14.3 * roughness - 9.95;\n	float b = roughness < 0.25 ? 44.0 * r2 - 23.7 * roughness + 3.26 : 1.97 * r2 - 3.27 * roughness + 0.72;\n	float DG = exp( a * dotNV + b ) + ( roughness < 0.25 ? 0.0 : 0.1 * ( roughness - 0.25 ) );\n	return saturate( DG * RECIPROCAL_PI );\n}\nvec2 DFGApprox( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {\n	float dotNV = saturate( dot( normal, viewDir ) );\n	const vec4 c0 = vec4( - 1, - 0.0275, - 0.572, 0.022 );\n	const vec4 c1 = vec4( 1, 0.0425, 1.04, - 0.04 );\n	vec4 r = roughness * c0 + c1;\n	float a004 = min( r.x * r.x, exp2( - 9.28 * dotNV ) ) * r.x + r.y;\n	vec2 fab = vec2( - 1.04, 1.04 ) * a004 + r.zw;\n	return fab;\n}\nvec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {\n	vec2 fab = DFGApprox( normal, viewDir, roughness );\n	return specularColor * fab.x + specularF90 * fab.y;\n}\n#ifdef USE_IRIDESCENCE\nvoid computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {\n#else\nvoid computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {\n#endif\n	vec2 fab = DFGApprox( normal, viewDir, roughness );\n	#ifdef USE_IRIDESCENCE\n		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );\n	#else\n		vec3 Fr = specularColor;\n	#endif\n	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;\n	float Ess = fab.x + fab.y;\n	float Ems = 1.0 - Ess;\n	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );\n	singleScatter += FssEss;\n	multiScatter += Fms * Ems;\n}\n#if NUM_RECT_AREA_LIGHTS > 0\n	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {\n		vec3 normal = geometryNormal;\n		vec3 viewDir = geometryViewDir;\n		vec3 position = geometryPosition;\n		vec3 lightPos = rectAreaLight.position;\n		vec3 halfWidth = rectAreaLight.halfWidth;\n		vec3 halfHeight = rectAreaLight.halfHeight;\n		vec3 lightColor = rectAreaLight.color;\n		float roughness = material.roughness;\n		vec3 rectCoords[ 4 ];\n		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;\n		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;\n		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;\n		vec2 uv = LTC_Uv( normal, viewDir, roughness );\n		vec4 t1 = texture2D( ltc_1, uv );\n		vec4 t2 = texture2D( ltc_2, uv );\n		mat3 mInv = mat3(\n			vec3( t1.x, 0, t1.y ),\n			vec3(    0, 1,    0 ),\n			vec3( t1.z, 0, t1.w )\n		);\n		vec3 fresnel = ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );\n		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );\n		reflectedLight.directDiffuse += lightColor * material.diffuseColor * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );\n	}\n#endif\nvoid RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {\n	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );\n	vec3 irradiance = dotNL * directLight.color;\n	#ifdef USE_CLEARCOAT\n		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );\n		vec3 ccIrradiance = dotNLcc * directLight.color;\n		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );\n	#endif\n	#ifdef USE_SHEEN\n		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );\n	#endif\n	reflectedLight.directSpecular += irradiance * BRDF_GGX( directLight.direction, geometryViewDir, geometryNormal, material );\n	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {\n	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );\n}\nvoid RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {\n	#ifdef USE_CLEARCOAT\n		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );\n	#endif\n	#ifdef USE_SHEEN\n		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );\n	#endif\n	vec3 singleScattering = vec3( 0.0 );\n	vec3 multiScattering = vec3( 0.0 );\n	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;\n	#ifdef USE_IRIDESCENCE\n		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnel, material.roughness, singleScattering, multiScattering );\n	#else\n		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScattering, multiScattering );\n	#endif\n	vec3 totalScattering = singleScattering + multiScattering;\n	vec3 diffuse = material.diffuseColor * ( 1.0 - max( max( totalScattering.r, totalScattering.g ), totalScattering.b ) );\n	reflectedLight.indirectSpecular += radiance * singleScattering;\n	reflectedLight.indirectSpecular += multiScattering * cosineWeightedIrradiance;\n	reflectedLight.indirectDiffuse += diffuse * cosineWeightedIrradiance;\n}\n#define RE_Direct				RE_Direct_Physical\n#define RE_Direct_RectArea		RE_Direct_RectArea_Physical\n#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical\n#define RE_IndirectSpecular		RE_IndirectSpecular_Physical\nfloat computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {\n	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );\n}";
var lights_fragment_begin = "\nvec3 geometryPosition = - vViewPosition;\nvec3 geometryNormal = normal;\nvec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );\nvec3 geometryClearcoatNormal = vec3( 0.0 );\n#ifdef USE_CLEARCOAT\n	geometryClearcoatNormal = clearcoatNormal;\n#endif\n#ifdef USE_IRIDESCENCE\n	float dotNVi = saturate( dot( normal, geometryViewDir ) );\n	if ( material.iridescenceThickness == 0.0 ) {\n		material.iridescence = 0.0;\n	} else {\n		material.iridescence = saturate( material.iridescence );\n	}\n	if ( material.iridescence > 0.0 ) {\n		material.iridescenceFresnel = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );\n		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );\n	}\n#endif\nIncidentLight directLight;\n#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )\n	PointLight pointLight;\n	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0\n	PointLightShadow pointLightShadow;\n	#endif\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {\n		pointLight = pointLights[ i ];\n		getPointLightInfo( pointLight, geometryPosition, directLight );\n		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS )\n		pointLightShadow = pointLightShadows[ i ];\n		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;\n		#endif\n		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n	}\n	#pragma unroll_loop_end\n#endif\n#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )\n	SpotLight spotLight;\n	vec4 spotColor;\n	vec3 spotLightCoord;\n	bool inSpotLightMap;\n	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0\n	SpotLightShadow spotLightShadow;\n	#endif\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {\n		spotLight = spotLights[ i ];\n		getSpotLightInfo( spotLight, geometryPosition, directLight );\n		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )\n		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX\n		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )\n		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS\n		#else\n		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )\n		#endif\n		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )\n			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;\n			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );\n			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );\n			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;\n		#endif\n		#undef SPOT_LIGHT_MAP_INDEX\n		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )\n		spotLightShadow = spotLightShadows[ i ];\n		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n		#endif\n		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n	}\n	#pragma unroll_loop_end\n#endif\n#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )\n	DirectionalLight directionalLight;\n	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n	DirectionalLightShadow directionalLightShadow;\n	#endif\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {\n		directionalLight = directionalLights[ i ];\n		getDirectionalLightInfo( directionalLight, directLight );\n		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )\n		directionalLightShadow = directionalLightShadows[ i ];\n		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n		#endif\n		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n	}\n	#pragma unroll_loop_end\n#endif\n#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )\n	RectAreaLight rectAreaLight;\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {\n		rectAreaLight = rectAreaLights[ i ];\n		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n	}\n	#pragma unroll_loop_end\n#endif\n#if defined( RE_IndirectDiffuse )\n	vec3 iblIrradiance = vec3( 0.0 );\n	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );\n	#if defined( USE_LIGHT_PROBES )\n		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );\n	#endif\n	#if ( NUM_HEMI_LIGHTS > 0 )\n		#pragma unroll_loop_start\n		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {\n			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );\n		}\n		#pragma unroll_loop_end\n	#endif\n#endif\n#if defined( RE_IndirectSpecular )\n	vec3 radiance = vec3( 0.0 );\n	vec3 clearcoatRadiance = vec3( 0.0 );\n#endif";
var lights_fragment_maps = "#if defined( RE_IndirectDiffuse )\n	#ifdef USE_LIGHTMAP\n		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );\n		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;\n		irradiance += lightMapIrradiance;\n	#endif\n	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )\n		iblIrradiance += getIBLIrradiance( geometryNormal );\n	#endif\n#endif\n#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )\n	#ifdef USE_ANISOTROPY\n		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );\n	#else\n		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );\n	#endif\n	#ifdef USE_CLEARCOAT\n		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );\n	#endif\n#endif";
var lights_fragment_end = "#if defined( RE_IndirectDiffuse )\n	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#endif\n#if defined( RE_IndirectSpecular )\n	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );\n#endif";
var logdepthbuf_fragment = "#if defined( USE_LOGDEPTHBUF )\n	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;\n#endif";
var logdepthbuf_pars_fragment = "#if defined( USE_LOGDEPTHBUF )\n	uniform float logDepthBufFC;\n	varying float vFragDepth;\n	varying float vIsPerspective;\n#endif";
var logdepthbuf_pars_vertex = "#ifdef USE_LOGDEPTHBUF\n	varying float vFragDepth;\n	varying float vIsPerspective;\n#endif";
var logdepthbuf_vertex = "#ifdef USE_LOGDEPTHBUF\n	vFragDepth = 1.0 + gl_Position.w;\n	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );\n#endif";
var map_fragment = "#ifdef USE_MAP\n	vec4 sampledDiffuseColor = texture2D( map, vMapUv );\n	#ifdef DECODE_VIDEO_TEXTURE\n		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );\n	#endif\n	diffuseColor *= sampledDiffuseColor;\n#endif";
var map_pars_fragment = "#ifdef USE_MAP\n	uniform sampler2D map;\n#endif";
var map_particle_fragment = "#if defined( USE_MAP ) || defined( USE_ALPHAMAP )\n	#if defined( USE_POINTS_UV )\n		vec2 uv = vUv;\n	#else\n		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;\n	#endif\n#endif\n#ifdef USE_MAP\n	diffuseColor *= texture2D( map, uv );\n#endif\n#ifdef USE_ALPHAMAP\n	diffuseColor.a *= texture2D( alphaMap, uv ).g;\n#endif";
var map_particle_pars_fragment = "#if defined( USE_POINTS_UV )\n	varying vec2 vUv;\n#else\n	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )\n		uniform mat3 uvTransform;\n	#endif\n#endif\n#ifdef USE_MAP\n	uniform sampler2D map;\n#endif\n#ifdef USE_ALPHAMAP\n	uniform sampler2D alphaMap;\n#endif";
var metalnessmap_fragment = "float metalnessFactor = metalness;\n#ifdef USE_METALNESSMAP\n	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );\n	metalnessFactor *= texelMetalness.b;\n#endif";
var metalnessmap_pars_fragment = "#ifdef USE_METALNESSMAP\n	uniform sampler2D metalnessMap;\n#endif";
var morphinstance_vertex = "#ifdef USE_INSTANCING_MORPH\n	float morphTargetInfluences[ MORPHTARGETS_COUNT ];\n	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;\n	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {\n		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;\n	}\n#endif";
var morphcolor_vertex = "#if defined( USE_MORPHCOLORS )\n	vColor *= morphTargetBaseInfluence;\n	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {\n		#if defined( USE_COLOR_ALPHA )\n			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];\n		#elif defined( USE_COLOR )\n			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];\n		#endif\n	}\n#endif";
var morphnormal_vertex = "#ifdef USE_MORPHNORMALS\n	objectNormal *= morphTargetBaseInfluence;\n	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {\n		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];\n	}\n#endif";
var morphtarget_pars_vertex = "#ifdef USE_MORPHTARGETS\n	#ifndef USE_INSTANCING_MORPH\n		uniform float morphTargetBaseInfluence;\n		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];\n	#endif\n	uniform sampler2DArray morphTargetsTexture;\n	uniform ivec2 morphTargetsTextureSize;\n	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {\n		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;\n		int y = texelIndex / morphTargetsTextureSize.x;\n		int x = texelIndex - y * morphTargetsTextureSize.x;\n		ivec3 morphUV = ivec3( x, y, morphTargetIndex );\n		return texelFetch( morphTargetsTexture, morphUV, 0 );\n	}\n#endif";
var morphtarget_vertex = "#ifdef USE_MORPHTARGETS\n	transformed *= morphTargetBaseInfluence;\n	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {\n		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];\n	}\n#endif";
var normal_fragment_begin = "float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;\n#ifdef FLAT_SHADED\n	vec3 fdx = dFdx( vViewPosition );\n	vec3 fdy = dFdy( vViewPosition );\n	vec3 normal = normalize( cross( fdx, fdy ) );\n#else\n	vec3 normal = normalize( vNormal );\n	#ifdef DOUBLE_SIDED\n		normal *= faceDirection;\n	#endif\n#endif\n#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )\n	#ifdef USE_TANGENT\n		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );\n	#else\n		mat3 tbn = getTangentFrame( - vViewPosition, normal,\n		#if defined( USE_NORMALMAP )\n			vNormalMapUv\n		#elif defined( USE_CLEARCOAT_NORMALMAP )\n			vClearcoatNormalMapUv\n		#else\n			vUv\n		#endif\n		);\n	#endif\n	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )\n		tbn[0] *= faceDirection;\n		tbn[1] *= faceDirection;\n	#endif\n#endif\n#ifdef USE_CLEARCOAT_NORMALMAP\n	#ifdef USE_TANGENT\n		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );\n	#else\n		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );\n	#endif\n	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )\n		tbn2[0] *= faceDirection;\n		tbn2[1] *= faceDirection;\n	#endif\n#endif\nvec3 nonPerturbedNormal = normal;";
var normal_fragment_maps = "#ifdef USE_NORMALMAP_OBJECTSPACE\n	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n	#ifdef FLIP_SIDED\n		normal = - normal;\n	#endif\n	#ifdef DOUBLE_SIDED\n		normal = normal * faceDirection;\n	#endif\n	normal = normalize( normalMatrix * normal );\n#elif defined( USE_NORMALMAP_TANGENTSPACE )\n	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;\n	mapN.xy *= normalScale;\n	normal = normalize( tbn * mapN );\n#elif defined( USE_BUMPMAP )\n	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );\n#endif";
var normal_pars_fragment = "#ifndef FLAT_SHADED\n	varying vec3 vNormal;\n	#ifdef USE_TANGENT\n		varying vec3 vTangent;\n		varying vec3 vBitangent;\n	#endif\n#endif";
var normal_pars_vertex = "#ifndef FLAT_SHADED\n	varying vec3 vNormal;\n	#ifdef USE_TANGENT\n		varying vec3 vTangent;\n		varying vec3 vBitangent;\n	#endif\n#endif";
var normal_vertex = "#ifndef FLAT_SHADED\n	vNormal = normalize( transformedNormal );\n	#ifdef USE_TANGENT\n		vTangent = normalize( transformedTangent );\n		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );\n	#endif\n#endif";
var normalmap_pars_fragment = "#ifdef USE_NORMALMAP\n	uniform sampler2D normalMap;\n	uniform vec2 normalScale;\n#endif\n#ifdef USE_NORMALMAP_OBJECTSPACE\n	uniform mat3 normalMatrix;\n#endif\n#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )\n	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {\n		vec3 q0 = dFdx( eye_pos.xyz );\n		vec3 q1 = dFdy( eye_pos.xyz );\n		vec2 st0 = dFdx( uv.st );\n		vec2 st1 = dFdy( uv.st );\n		vec3 N = surf_norm;\n		vec3 q1perp = cross( q1, N );\n		vec3 q0perp = cross( N, q0 );\n		vec3 T = q1perp * st0.x + q0perp * st1.x;\n		vec3 B = q1perp * st0.y + q0perp * st1.y;\n		float det = max( dot( T, T ), dot( B, B ) );\n		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );\n		return mat3( T * scale, B * scale, N );\n	}\n#endif";
var clearcoat_normal_fragment_begin = "#ifdef USE_CLEARCOAT\n	vec3 clearcoatNormal = nonPerturbedNormal;\n#endif";
var clearcoat_normal_fragment_maps = "#ifdef USE_CLEARCOAT_NORMALMAP\n	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;\n	clearcoatMapN.xy *= clearcoatNormalScale;\n	clearcoatNormal = normalize( tbn2 * clearcoatMapN );\n#endif";
var clearcoat_pars_fragment = "#ifdef USE_CLEARCOATMAP\n	uniform sampler2D clearcoatMap;\n#endif\n#ifdef USE_CLEARCOAT_NORMALMAP\n	uniform sampler2D clearcoatNormalMap;\n	uniform vec2 clearcoatNormalScale;\n#endif\n#ifdef USE_CLEARCOAT_ROUGHNESSMAP\n	uniform sampler2D clearcoatRoughnessMap;\n#endif";
var iridescence_pars_fragment = "#ifdef USE_IRIDESCENCEMAP\n	uniform sampler2D iridescenceMap;\n#endif\n#ifdef USE_IRIDESCENCE_THICKNESSMAP\n	uniform sampler2D iridescenceThicknessMap;\n#endif";
var opaque_fragment = "#ifdef OPAQUE\ndiffuseColor.a = 1.0;\n#endif\n#ifdef USE_TRANSMISSION\ndiffuseColor.a *= material.transmissionAlpha;\n#endif\ngl_FragColor = vec4( outgoingLight, diffuseColor.a );";
var packing = "vec3 packNormalToRGB( const in vec3 normal ) {\n	return normalize( normal ) * 0.5 + 0.5;\n}\nvec3 unpackRGBToNormal( const in vec3 rgb ) {\n	return 2.0 * rgb.xyz - 1.0;\n}\nconst float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;\nconst float Inv255 = 1. / 255.;\nconst vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );\nconst vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );\nconst vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );\nconst vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );\nvec4 packDepthToRGBA( const in float v ) {\n	if( v <= 0.0 )\n		return vec4( 0., 0., 0., 0. );\n	if( v >= 1.0 )\n		return vec4( 1., 1., 1., 1. );\n	float vuf;\n	float af = modf( v * PackFactors.a, vuf );\n	float bf = modf( vuf * ShiftRight8, vuf );\n	float gf = modf( vuf * ShiftRight8, vuf );\n	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );\n}\nvec3 packDepthToRGB( const in float v ) {\n	if( v <= 0.0 )\n		return vec3( 0., 0., 0. );\n	if( v >= 1.0 )\n		return vec3( 1., 1., 1. );\n	float vuf;\n	float bf = modf( v * PackFactors.b, vuf );\n	float gf = modf( vuf * ShiftRight8, vuf );\n	return vec3( vuf * Inv255, gf * PackUpscale, bf );\n}\nvec2 packDepthToRG( const in float v ) {\n	if( v <= 0.0 )\n		return vec2( 0., 0. );\n	if( v >= 1.0 )\n		return vec2( 1., 1. );\n	float vuf;\n	float gf = modf( v * 256., vuf );\n	return vec2( vuf * Inv255, gf );\n}\nfloat unpackRGBAToDepth( const in vec4 v ) {\n	return dot( v, UnpackFactors4 );\n}\nfloat unpackRGBToDepth( const in vec3 v ) {\n	return dot( v, UnpackFactors3 );\n}\nfloat unpackRGToDepth( const in vec2 v ) {\n	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;\n}\nvec4 pack2HalfToRGBA( const in vec2 v ) {\n	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );\n	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );\n}\nvec2 unpackRGBATo2Half( const in vec4 v ) {\n	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );\n}\nfloat viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {\n	return ( viewZ + near ) / ( near - far );\n}\nfloat orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {\n	return depth * ( near - far ) - near;\n}\nfloat viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {\n	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );\n}\nfloat perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {\n	return ( near * far ) / ( ( far - near ) * depth - far );\n}";
var premultiplied_alpha_fragment = "#ifdef PREMULTIPLIED_ALPHA\n	gl_FragColor.rgb *= gl_FragColor.a;\n#endif";
var project_vertex = "vec4 mvPosition = vec4( transformed, 1.0 );\n#ifdef USE_BATCHING\n	mvPosition = batchingMatrix * mvPosition;\n#endif\n#ifdef USE_INSTANCING\n	mvPosition = instanceMatrix * mvPosition;\n#endif\nmvPosition = modelViewMatrix * mvPosition;\ngl_Position = projectionMatrix * mvPosition;";
var dithering_fragment = "#ifdef DITHERING\n	gl_FragColor.rgb = dithering( gl_FragColor.rgb );\n#endif";
var dithering_pars_fragment = "#ifdef DITHERING\n	vec3 dithering( vec3 color ) {\n		float grid_position = rand( gl_FragCoord.xy );\n		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );\n		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );\n		return color + dither_shift_RGB;\n	}\n#endif";
var roughnessmap_fragment = "float roughnessFactor = roughness;\n#ifdef USE_ROUGHNESSMAP\n	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );\n	roughnessFactor *= texelRoughness.g;\n#endif";
var roughnessmap_pars_fragment = "#ifdef USE_ROUGHNESSMAP\n	uniform sampler2D roughnessMap;\n#endif";
var shadowmap_pars_fragment = "#if NUM_SPOT_LIGHT_COORDS > 0\n	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];\n#endif\n#if NUM_SPOT_LIGHT_MAPS > 0\n	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];\n#endif\n#ifdef USE_SHADOWMAP\n	#if NUM_DIR_LIGHT_SHADOWS > 0\n		uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];\n		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];\n		struct DirectionalLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n		};\n		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];\n	#endif\n	#if NUM_SPOT_LIGHT_SHADOWS > 0\n		uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];\n		struct SpotLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n		};\n		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];\n	#endif\n	#if NUM_POINT_LIGHT_SHADOWS > 0\n		uniform sampler2D pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];\n		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];\n		struct PointLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n			float shadowCameraNear;\n			float shadowCameraFar;\n		};\n		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];\n	#endif\n	float texture2DCompare( sampler2D depths, vec2 uv, float compare ) {\n		return step( compare, unpackRGBAToDepth( texture2D( depths, uv ) ) );\n	}\n	vec2 texture2DDistribution( sampler2D shadow, vec2 uv ) {\n		return unpackRGBATo2Half( texture2D( shadow, uv ) );\n	}\n	float VSMShadow (sampler2D shadow, vec2 uv, float compare ){\n		float occlusion = 1.0;\n		vec2 distribution = texture2DDistribution( shadow, uv );\n		float hard_shadow = step( compare , distribution.x );\n		if (hard_shadow != 1.0 ) {\n			float distance = compare - distribution.x ;\n			float variance = max( 0.00000, distribution.y * distribution.y );\n			float softness_probability = variance / (variance + distance * distance );			softness_probability = clamp( ( softness_probability - 0.3 ) / ( 0.95 - 0.3 ), 0.0, 1.0 );			occlusion = clamp( max( hard_shadow, softness_probability ), 0.0, 1.0 );\n		}\n		return occlusion;\n	}\n	float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {\n		float shadow = 1.0;\n		shadowCoord.xyz /= shadowCoord.w;\n		shadowCoord.z += shadowBias;\n		bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;\n		bool frustumTest = inFrustum && shadowCoord.z <= 1.0;\n		if ( frustumTest ) {\n		#if defined( SHADOWMAP_TYPE_PCF )\n			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;\n			float dx0 = - texelSize.x * shadowRadius;\n			float dy0 = - texelSize.y * shadowRadius;\n			float dx1 = + texelSize.x * shadowRadius;\n			float dy1 = + texelSize.y * shadowRadius;\n			float dx2 = dx0 / 2.0;\n			float dy2 = dy0 / 2.0;\n			float dx3 = dx1 / 2.0;\n			float dy3 = dy1 / 2.0;\n			shadow = (\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy2 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy2 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy2 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, 0.0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, 0.0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, 0.0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, 0.0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx2, dy3 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy3 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx3, dy3 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx0, dy1 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( 0.0, dy1 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, shadowCoord.xy + vec2( dx1, dy1 ), shadowCoord.z )\n			) * ( 1.0 / 17.0 );\n		#elif defined( SHADOWMAP_TYPE_PCF_SOFT )\n			vec2 texelSize = vec2( 1.0 ) / shadowMapSize;\n			float dx = texelSize.x;\n			float dy = texelSize.y;\n			vec2 uv = shadowCoord.xy;\n			vec2 f = fract( uv * shadowMapSize + 0.5 );\n			uv -= f * texelSize;\n			shadow = (\n				texture2DCompare( shadowMap, uv, shadowCoord.z ) +\n				texture2DCompare( shadowMap, uv + vec2( dx, 0.0 ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, uv + vec2( 0.0, dy ), shadowCoord.z ) +\n				texture2DCompare( shadowMap, uv + texelSize, shadowCoord.z ) +\n				mix( texture2DCompare( shadowMap, uv + vec2( -dx, 0.0 ), shadowCoord.z ),\n					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 0.0 ), shadowCoord.z ),\n					 f.x ) +\n				mix( texture2DCompare( shadowMap, uv + vec2( -dx, dy ), shadowCoord.z ),\n					 texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, dy ), shadowCoord.z ),\n					 f.x ) +\n				mix( texture2DCompare( shadowMap, uv + vec2( 0.0, -dy ), shadowCoord.z ),\n					 texture2DCompare( shadowMap, uv + vec2( 0.0, 2.0 * dy ), shadowCoord.z ),\n					 f.y ) +\n				mix( texture2DCompare( shadowMap, uv + vec2( dx, -dy ), shadowCoord.z ),\n					 texture2DCompare( shadowMap, uv + vec2( dx, 2.0 * dy ), shadowCoord.z ),\n					 f.y ) +\n				mix( mix( texture2DCompare( shadowMap, uv + vec2( -dx, -dy ), shadowCoord.z ),\n						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, -dy ), shadowCoord.z ),\n						  f.x ),\n					 mix( texture2DCompare( shadowMap, uv + vec2( -dx, 2.0 * dy ), shadowCoord.z ),\n						  texture2DCompare( shadowMap, uv + vec2( 2.0 * dx, 2.0 * dy ), shadowCoord.z ),\n						  f.x ),\n					 f.y )\n			) * ( 1.0 / 9.0 );\n		#elif defined( SHADOWMAP_TYPE_VSM )\n			shadow = VSMShadow( shadowMap, shadowCoord.xy, shadowCoord.z );\n		#else\n			shadow = texture2DCompare( shadowMap, shadowCoord.xy, shadowCoord.z );\n		#endif\n		}\n		return mix( 1.0, shadow, shadowIntensity );\n	}\n	vec2 cubeToUV( vec3 v, float texelSizeY ) {\n		vec3 absV = abs( v );\n		float scaleToCube = 1.0 / max( absV.x, max( absV.y, absV.z ) );\n		absV *= scaleToCube;\n		v *= scaleToCube * ( 1.0 - 2.0 * texelSizeY );\n		vec2 planar = v.xy;\n		float almostATexel = 1.5 * texelSizeY;\n		float almostOne = 1.0 - almostATexel;\n		if ( absV.z >= almostOne ) {\n			if ( v.z > 0.0 )\n				planar.x = 4.0 - v.x;\n		} else if ( absV.x >= almostOne ) {\n			float signX = sign( v.x );\n			planar.x = v.z * signX + 2.0 * signX;\n		} else if ( absV.y >= almostOne ) {\n			float signY = sign( v.y );\n			planar.x = v.x + 2.0 * signY + 2.0;\n			planar.y = v.z * signY - 2.0;\n		}\n		return vec2( 0.125, 0.25 ) * planar + vec2( 0.375, 0.75 );\n	}\n	float getPointShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {\n		float shadow = 1.0;\n		vec3 lightToPosition = shadowCoord.xyz;\n		\n		float lightToPositionLength = length( lightToPosition );\n		if ( lightToPositionLength - shadowCameraFar <= 0.0 && lightToPositionLength - shadowCameraNear >= 0.0 ) {\n			float dp = ( lightToPositionLength - shadowCameraNear ) / ( shadowCameraFar - shadowCameraNear );			dp += shadowBias;\n			vec3 bd3D = normalize( lightToPosition );\n			vec2 texelSize = vec2( 1.0 ) / ( shadowMapSize * vec2( 4.0, 2.0 ) );\n			#if defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_PCF_SOFT ) || defined( SHADOWMAP_TYPE_VSM )\n				vec2 offset = vec2( - 1, 1 ) * shadowRadius * texelSize.y;\n				shadow = (\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyy, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyy, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xyx, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yyx, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxy, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxy, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.xxx, texelSize.y ), dp ) +\n					texture2DCompare( shadowMap, cubeToUV( bd3D + offset.yxx, texelSize.y ), dp )\n				) * ( 1.0 / 9.0 );\n			#else\n				shadow = texture2DCompare( shadowMap, cubeToUV( bd3D, texelSize.y ), dp );\n			#endif\n		}\n		return mix( 1.0, shadow, shadowIntensity );\n	}\n#endif";
var shadowmap_pars_vertex = "#if NUM_SPOT_LIGHT_COORDS > 0\n	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];\n	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];\n#endif\n#ifdef USE_SHADOWMAP\n	#if NUM_DIR_LIGHT_SHADOWS > 0\n		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];\n		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];\n		struct DirectionalLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n		};\n		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];\n	#endif\n	#if NUM_SPOT_LIGHT_SHADOWS > 0\n		struct SpotLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n		};\n		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];\n	#endif\n	#if NUM_POINT_LIGHT_SHADOWS > 0\n		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];\n		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];\n		struct PointLightShadow {\n			float shadowIntensity;\n			float shadowBias;\n			float shadowNormalBias;\n			float shadowRadius;\n			vec2 shadowMapSize;\n			float shadowCameraNear;\n			float shadowCameraFar;\n		};\n		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];\n	#endif\n#endif";
var shadowmap_vertex = "#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )\n	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );\n	vec4 shadowWorldPosition;\n#endif\n#if defined( USE_SHADOWMAP )\n	#if NUM_DIR_LIGHT_SHADOWS > 0\n		#pragma unroll_loop_start\n		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {\n			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );\n			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;\n		}\n		#pragma unroll_loop_end\n	#endif\n	#if NUM_POINT_LIGHT_SHADOWS > 0\n		#pragma unroll_loop_start\n		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {\n			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );\n			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;\n		}\n		#pragma unroll_loop_end\n	#endif\n#endif\n#if NUM_SPOT_LIGHT_COORDS > 0\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {\n		shadowWorldPosition = worldPosition;\n		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )\n			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;\n		#endif\n		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;\n	}\n	#pragma unroll_loop_end\n#endif";
var shadowmask_pars_fragment = "float getShadowMask() {\n	float shadow = 1.0;\n	#ifdef USE_SHADOWMAP\n	#if NUM_DIR_LIGHT_SHADOWS > 0\n	DirectionalLightShadow directionalLight;\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {\n		directionalLight = directionalLightShadows[ i ];\n		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;\n	}\n	#pragma unroll_loop_end\n	#endif\n	#if NUM_SPOT_LIGHT_SHADOWS > 0\n	SpotLightShadow spotLight;\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {\n		spotLight = spotLightShadows[ i ];\n		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;\n	}\n	#pragma unroll_loop_end\n	#endif\n	#if NUM_POINT_LIGHT_SHADOWS > 0\n	PointLightShadow pointLight;\n	#pragma unroll_loop_start\n	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {\n		pointLight = pointLightShadows[ i ];\n		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;\n	}\n	#pragma unroll_loop_end\n	#endif\n	#endif\n	return shadow;\n}";
var skinbase_vertex = "#ifdef USE_SKINNING\n	mat4 boneMatX = getBoneMatrix( skinIndex.x );\n	mat4 boneMatY = getBoneMatrix( skinIndex.y );\n	mat4 boneMatZ = getBoneMatrix( skinIndex.z );\n	mat4 boneMatW = getBoneMatrix( skinIndex.w );\n#endif";
var skinning_pars_vertex = "#ifdef USE_SKINNING\n	uniform mat4 bindMatrix;\n	uniform mat4 bindMatrixInverse;\n	uniform highp sampler2D boneTexture;\n	mat4 getBoneMatrix( const in float i ) {\n		int size = textureSize( boneTexture, 0 ).x;\n		int j = int( i ) * 4;\n		int x = j % size;\n		int y = j / size;\n		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );\n		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );\n		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );\n		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );\n		return mat4( v1, v2, v3, v4 );\n	}\n#endif";
var skinning_vertex = "#ifdef USE_SKINNING\n	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );\n	vec4 skinned = vec4( 0.0 );\n	skinned += boneMatX * skinVertex * skinWeight.x;\n	skinned += boneMatY * skinVertex * skinWeight.y;\n	skinned += boneMatZ * skinVertex * skinWeight.z;\n	skinned += boneMatW * skinVertex * skinWeight.w;\n	transformed = ( bindMatrixInverse * skinned ).xyz;\n#endif";
var skinnormal_vertex = "#ifdef USE_SKINNING\n	mat4 skinMatrix = mat4( 0.0 );\n	skinMatrix += skinWeight.x * boneMatX;\n	skinMatrix += skinWeight.y * boneMatY;\n	skinMatrix += skinWeight.z * boneMatZ;\n	skinMatrix += skinWeight.w * boneMatW;\n	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;\n	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;\n	#ifdef USE_TANGENT\n		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;\n	#endif\n#endif";
var specularmap_fragment = "float specularStrength;\n#ifdef USE_SPECULARMAP\n	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );\n	specularStrength = texelSpecular.r;\n#else\n	specularStrength = 1.0;\n#endif";
var specularmap_pars_fragment = "#ifdef USE_SPECULARMAP\n	uniform sampler2D specularMap;\n#endif";
var tonemapping_fragment = "#if defined( TONE_MAPPING )\n	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );\n#endif";
var tonemapping_pars_fragment = "#ifndef saturate\n#define saturate( a ) clamp( a, 0.0, 1.0 )\n#endif\nuniform float toneMappingExposure;\nvec3 LinearToneMapping( vec3 color ) {\n	return saturate( toneMappingExposure * color );\n}\nvec3 ReinhardToneMapping( vec3 color ) {\n	color *= toneMappingExposure;\n	return saturate( color / ( vec3( 1.0 ) + color ) );\n}\nvec3 CineonToneMapping( vec3 color ) {\n	color *= toneMappingExposure;\n	color = max( vec3( 0.0 ), color - 0.004 );\n	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );\n}\nvec3 RRTAndODTFit( vec3 v ) {\n	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;\n	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;\n	return a / b;\n}\nvec3 ACESFilmicToneMapping( vec3 color ) {\n	const mat3 ACESInputMat = mat3(\n		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),\n		vec3( 0.04823, 0.01566, 0.83777 )\n	);\n	const mat3 ACESOutputMat = mat3(\n		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),\n		vec3( -0.07367, -0.00605,  1.07602 )\n	);\n	color *= toneMappingExposure / 0.6;\n	color = ACESInputMat * color;\n	color = RRTAndODTFit( color );\n	color = ACESOutputMat * color;\n	return saturate( color );\n}\nconst mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(\n	vec3( 1.6605, - 0.1246, - 0.0182 ),\n	vec3( - 0.5876, 1.1329, - 0.1006 ),\n	vec3( - 0.0728, - 0.0083, 1.1187 )\n);\nconst mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(\n	vec3( 0.6274, 0.0691, 0.0164 ),\n	vec3( 0.3293, 0.9195, 0.0880 ),\n	vec3( 0.0433, 0.0113, 0.8956 )\n);\nvec3 agxDefaultContrastApprox( vec3 x ) {\n	vec3 x2 = x * x;\n	vec3 x4 = x2 * x2;\n	return + 15.5 * x4 * x2\n		- 40.14 * x4 * x\n		+ 31.96 * x4\n		- 6.868 * x2 * x\n		+ 0.4298 * x2\n		+ 0.1191 * x\n		- 0.00232;\n}\nvec3 AgXToneMapping( vec3 color ) {\n	const mat3 AgXInsetMatrix = mat3(\n		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),\n		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),\n		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )\n	);\n	const mat3 AgXOutsetMatrix = mat3(\n		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),\n		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),\n		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )\n	);\n	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;\n	color *= toneMappingExposure;\n	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;\n	color = AgXInsetMatrix * color;\n	color = max( color, 1e-10 );	color = log2( color );\n	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );\n	color = clamp( color, 0.0, 1.0 );\n	color = agxDefaultContrastApprox( color );\n	color = AgXOutsetMatrix * color;\n	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );\n	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;\n	color = clamp( color, 0.0, 1.0 );\n	return color;\n}\nvec3 NeutralToneMapping( vec3 color ) {\n	const float StartCompression = 0.8 - 0.04;\n	const float Desaturation = 0.15;\n	color *= toneMappingExposure;\n	float x = min( color.r, min( color.g, color.b ) );\n	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;\n	color -= offset;\n	float peak = max( color.r, max( color.g, color.b ) );\n	if ( peak < StartCompression ) return color;\n	float d = 1. - StartCompression;\n	float newPeak = 1. - d * d / ( peak + d - StartCompression );\n	color *= newPeak / peak;\n	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );\n	return mix( color, vec3( newPeak ), g );\n}\nvec3 CustomToneMapping( vec3 color ) { return color; }";
var transmission_fragment = "#ifdef USE_TRANSMISSION\n	material.transmission = transmission;\n	material.transmissionAlpha = 1.0;\n	material.thickness = thickness;\n	material.attenuationDistance = attenuationDistance;\n	material.attenuationColor = attenuationColor;\n	#ifdef USE_TRANSMISSIONMAP\n		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;\n	#endif\n	#ifdef USE_THICKNESSMAP\n		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;\n	#endif\n	vec3 pos = vWorldPosition;\n	vec3 v = normalize( cameraPosition - pos );\n	vec3 n = inverseTransformDirection( normal, viewMatrix );\n	vec4 transmitted = getIBLVolumeRefraction(\n		n, v, material.roughness, material.diffuseColor, material.specularColor, material.specularF90,\n		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,\n		material.attenuationColor, material.attenuationDistance );\n	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );\n	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );\n#endif";
var transmission_pars_fragment = "#ifdef USE_TRANSMISSION\n	uniform float transmission;\n	uniform float thickness;\n	uniform float attenuationDistance;\n	uniform vec3 attenuationColor;\n	#ifdef USE_TRANSMISSIONMAP\n		uniform sampler2D transmissionMap;\n	#endif\n	#ifdef USE_THICKNESSMAP\n		uniform sampler2D thicknessMap;\n	#endif\n	uniform vec2 transmissionSamplerSize;\n	uniform sampler2D transmissionSamplerMap;\n	uniform mat4 modelMatrix;\n	uniform mat4 projectionMatrix;\n	varying vec3 vWorldPosition;\n	float w0( float a ) {\n		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );\n	}\n	float w1( float a ) {\n		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );\n	}\n	float w2( float a ){\n		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );\n	}\n	float w3( float a ) {\n		return ( 1.0 / 6.0 ) * ( a * a * a );\n	}\n	float g0( float a ) {\n		return w0( a ) + w1( a );\n	}\n	float g1( float a ) {\n		return w2( a ) + w3( a );\n	}\n	float h0( float a ) {\n		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );\n	}\n	float h1( float a ) {\n		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );\n	}\n	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {\n		uv = uv * texelSize.zw + 0.5;\n		vec2 iuv = floor( uv );\n		vec2 fuv = fract( uv );\n		float g0x = g0( fuv.x );\n		float g1x = g1( fuv.x );\n		float h0x = h0( fuv.x );\n		float h1x = h1( fuv.x );\n		float h0y = h0( fuv.y );\n		float h1y = h1( fuv.y );\n		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;\n		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;\n		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;\n		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;\n		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +\n			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );\n	}\n	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {\n		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );\n		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );\n		vec2 fLodSizeInv = 1.0 / fLodSize;\n		vec2 cLodSizeInv = 1.0 / cLodSize;\n		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );\n		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );\n		return mix( fSample, cSample, fract( lod ) );\n	}\n	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {\n		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );\n		vec3 modelScale;\n		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );\n		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );\n		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );\n		return normalize( refractionVector ) * thickness * modelScale;\n	}\n	float applyIorToRoughness( const in float roughness, const in float ior ) {\n		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );\n	}\n	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {\n		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );\n		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );\n	}\n	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {\n		if ( isinf( attenuationDistance ) ) {\n			return vec3( 1.0 );\n		} else {\n			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;\n			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;\n		}\n	}\n	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,\n		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,\n		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,\n		const in vec3 attenuationColor, const in float attenuationDistance ) {\n		vec4 transmittedLight;\n		vec3 transmittance;\n		#ifdef USE_DISPERSION\n			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;\n			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );\n			for ( int i = 0; i < 3; i ++ ) {\n				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );\n				vec3 refractedRayExit = position + transmissionRay;\n		\n				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );\n				vec2 refractionCoords = ndcPos.xy / ndcPos.w;\n				refractionCoords += 1.0;\n				refractionCoords /= 2.0;\n		\n				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );\n				transmittedLight[ i ] = transmissionSample[ i ];\n				transmittedLight.a += transmissionSample.a;\n				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];\n			}\n			transmittedLight.a /= 3.0;\n		\n		#else\n		\n			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );\n			vec3 refractedRayExit = position + transmissionRay;\n			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );\n			vec2 refractionCoords = ndcPos.xy / ndcPos.w;\n			refractionCoords += 1.0;\n			refractionCoords /= 2.0;\n			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );\n			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );\n		\n		#endif\n		vec3 attenuatedColor = transmittance * transmittedLight.rgb;\n		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );\n		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;\n		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );\n	}\n#endif";
var uv_pars_fragment = "#if defined( USE_UV ) || defined( USE_ANISOTROPY )\n	varying vec2 vUv;\n#endif\n#ifdef USE_MAP\n	varying vec2 vMapUv;\n#endif\n#ifdef USE_ALPHAMAP\n	varying vec2 vAlphaMapUv;\n#endif\n#ifdef USE_LIGHTMAP\n	varying vec2 vLightMapUv;\n#endif\n#ifdef USE_AOMAP\n	varying vec2 vAoMapUv;\n#endif\n#ifdef USE_BUMPMAP\n	varying vec2 vBumpMapUv;\n#endif\n#ifdef USE_NORMALMAP\n	varying vec2 vNormalMapUv;\n#endif\n#ifdef USE_EMISSIVEMAP\n	varying vec2 vEmissiveMapUv;\n#endif\n#ifdef USE_METALNESSMAP\n	varying vec2 vMetalnessMapUv;\n#endif\n#ifdef USE_ROUGHNESSMAP\n	varying vec2 vRoughnessMapUv;\n#endif\n#ifdef USE_ANISOTROPYMAP\n	varying vec2 vAnisotropyMapUv;\n#endif\n#ifdef USE_CLEARCOATMAP\n	varying vec2 vClearcoatMapUv;\n#endif\n#ifdef USE_CLEARCOAT_NORMALMAP\n	varying vec2 vClearcoatNormalMapUv;\n#endif\n#ifdef USE_CLEARCOAT_ROUGHNESSMAP\n	varying vec2 vClearcoatRoughnessMapUv;\n#endif\n#ifdef USE_IRIDESCENCEMAP\n	varying vec2 vIridescenceMapUv;\n#endif\n#ifdef USE_IRIDESCENCE_THICKNESSMAP\n	varying vec2 vIridescenceThicknessMapUv;\n#endif\n#ifdef USE_SHEEN_COLORMAP\n	varying vec2 vSheenColorMapUv;\n#endif\n#ifdef USE_SHEEN_ROUGHNESSMAP\n	varying vec2 vSheenRoughnessMapUv;\n#endif\n#ifdef USE_SPECULARMAP\n	varying vec2 vSpecularMapUv;\n#endif\n#ifdef USE_SPECULAR_COLORMAP\n	varying vec2 vSpecularColorMapUv;\n#endif\n#ifdef USE_SPECULAR_INTENSITYMAP\n	varying vec2 vSpecularIntensityMapUv;\n#endif\n#ifdef USE_TRANSMISSIONMAP\n	uniform mat3 transmissionMapTransform;\n	varying vec2 vTransmissionMapUv;\n#endif\n#ifdef USE_THICKNESSMAP\n	uniform mat3 thicknessMapTransform;\n	varying vec2 vThicknessMapUv;\n#endif";
var uv_pars_vertex = "#if defined( USE_UV ) || defined( USE_ANISOTROPY )\n	varying vec2 vUv;\n#endif\n#ifdef USE_MAP\n	uniform mat3 mapTransform;\n	varying vec2 vMapUv;\n#endif\n#ifdef USE_ALPHAMAP\n	uniform mat3 alphaMapTransform;\n	varying vec2 vAlphaMapUv;\n#endif\n#ifdef USE_LIGHTMAP\n	uniform mat3 lightMapTransform;\n	varying vec2 vLightMapUv;\n#endif\n#ifdef USE_AOMAP\n	uniform mat3 aoMapTransform;\n	varying vec2 vAoMapUv;\n#endif\n#ifdef USE_BUMPMAP\n	uniform mat3 bumpMapTransform;\n	varying vec2 vBumpMapUv;\n#endif\n#ifdef USE_NORMALMAP\n	uniform mat3 normalMapTransform;\n	varying vec2 vNormalMapUv;\n#endif\n#ifdef USE_DISPLACEMENTMAP\n	uniform mat3 displacementMapTransform;\n	varying vec2 vDisplacementMapUv;\n#endif\n#ifdef USE_EMISSIVEMAP\n	uniform mat3 emissiveMapTransform;\n	varying vec2 vEmissiveMapUv;\n#endif\n#ifdef USE_METALNESSMAP\n	uniform mat3 metalnessMapTransform;\n	varying vec2 vMetalnessMapUv;\n#endif\n#ifdef USE_ROUGHNESSMAP\n	uniform mat3 roughnessMapTransform;\n	varying vec2 vRoughnessMapUv;\n#endif\n#ifdef USE_ANISOTROPYMAP\n	uniform mat3 anisotropyMapTransform;\n	varying vec2 vAnisotropyMapUv;\n#endif\n#ifdef USE_CLEARCOATMAP\n	uniform mat3 clearcoatMapTransform;\n	varying vec2 vClearcoatMapUv;\n#endif\n#ifdef USE_CLEARCOAT_NORMALMAP\n	uniform mat3 clearcoatNormalMapTransform;\n	varying vec2 vClearcoatNormalMapUv;\n#endif\n#ifdef USE_CLEARCOAT_ROUGHNESSMAP\n	uniform mat3 clearcoatRoughnessMapTransform;\n	varying vec2 vClearcoatRoughnessMapUv;\n#endif\n#ifdef USE_SHEEN_COLORMAP\n	uniform mat3 sheenColorMapTransform;\n	varying vec2 vSheenColorMapUv;\n#endif\n#ifdef USE_SHEEN_ROUGHNESSMAP\n	uniform mat3 sheenRoughnessMapTransform;\n	varying vec2 vSheenRoughnessMapUv;\n#endif\n#ifdef USE_IRIDESCENCEMAP\n	uniform mat3 iridescenceMapTransform;\n	varying vec2 vIridescenceMapUv;\n#endif\n#ifdef USE_IRIDESCENCE_THICKNESSMAP\n	uniform mat3 iridescenceThicknessMapTransform;\n	varying vec2 vIridescenceThicknessMapUv;\n#endif\n#ifdef USE_SPECULARMAP\n	uniform mat3 specularMapTransform;\n	varying vec2 vSpecularMapUv;\n#endif\n#ifdef USE_SPECULAR_COLORMAP\n	uniform mat3 specularColorMapTransform;\n	varying vec2 vSpecularColorMapUv;\n#endif\n#ifdef USE_SPECULAR_INTENSITYMAP\n	uniform mat3 specularIntensityMapTransform;\n	varying vec2 vSpecularIntensityMapUv;\n#endif\n#ifdef USE_TRANSMISSIONMAP\n	uniform mat3 transmissionMapTransform;\n	varying vec2 vTransmissionMapUv;\n#endif\n#ifdef USE_THICKNESSMAP\n	uniform mat3 thicknessMapTransform;\n	varying vec2 vThicknessMapUv;\n#endif";
var uv_vertex = "#if defined( USE_UV ) || defined( USE_ANISOTROPY )\n	vUv = vec3( uv, 1 ).xy;\n#endif\n#ifdef USE_MAP\n	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_ALPHAMAP\n	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_LIGHTMAP\n	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_AOMAP\n	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_BUMPMAP\n	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_NORMALMAP\n	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_DISPLACEMENTMAP\n	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_EMISSIVEMAP\n	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_METALNESSMAP\n	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_ROUGHNESSMAP\n	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_ANISOTROPYMAP\n	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_CLEARCOATMAP\n	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_CLEARCOAT_NORMALMAP\n	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_CLEARCOAT_ROUGHNESSMAP\n	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_IRIDESCENCEMAP\n	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_IRIDESCENCE_THICKNESSMAP\n	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_SHEEN_COLORMAP\n	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_SHEEN_ROUGHNESSMAP\n	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_SPECULARMAP\n	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_SPECULAR_COLORMAP\n	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_SPECULAR_INTENSITYMAP\n	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_TRANSMISSIONMAP\n	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;\n#endif\n#ifdef USE_THICKNESSMAP\n	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;\n#endif";
var worldpos_vertex = "#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0\n	vec4 worldPosition = vec4( transformed, 1.0 );\n	#ifdef USE_BATCHING\n		worldPosition = batchingMatrix * worldPosition;\n	#endif\n	#ifdef USE_INSTANCING\n		worldPosition = instanceMatrix * worldPosition;\n	#endif\n	worldPosition = modelMatrix * worldPosition;\n#endif";
var vertex$h = "varying vec2 vUv;\nuniform mat3 uvTransform;\nvoid main() {\n	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;\n	gl_Position = vec4( position.xy, 1.0, 1.0 );\n}";
var fragment$h = "uniform sampler2D t2D;\nuniform float backgroundIntensity;\nvarying vec2 vUv;\nvoid main() {\n	vec4 texColor = texture2D( t2D, vUv );\n	#ifdef DECODE_VIDEO_TEXTURE\n		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );\n	#endif\n	texColor.rgb *= backgroundIntensity;\n	gl_FragColor = texColor;\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n}";
var vertex$g = "varying vec3 vWorldDirection;\n#include <common>\nvoid main() {\n	vWorldDirection = transformDirection( position, modelMatrix );\n	#include <begin_vertex>\n	#include <project_vertex>\n	gl_Position.z = gl_Position.w;\n}";
var fragment$g = "#ifdef ENVMAP_TYPE_CUBE\n	uniform samplerCube envMap;\n#elif defined( ENVMAP_TYPE_CUBE_UV )\n	uniform sampler2D envMap;\n#endif\nuniform float flipEnvMap;\nuniform float backgroundBlurriness;\nuniform float backgroundIntensity;\nuniform mat3 backgroundRotation;\nvarying vec3 vWorldDirection;\n#include <cube_uv_reflection_fragment>\nvoid main() {\n	#ifdef ENVMAP_TYPE_CUBE\n		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );\n	#elif defined( ENVMAP_TYPE_CUBE_UV )\n		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );\n	#else\n		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );\n	#endif\n	texColor.rgb *= backgroundIntensity;\n	gl_FragColor = texColor;\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n}";
var vertex$f = "varying vec3 vWorldDirection;\n#include <common>\nvoid main() {\n	vWorldDirection = transformDirection( position, modelMatrix );\n	#include <begin_vertex>\n	#include <project_vertex>\n	gl_Position.z = gl_Position.w;\n}";
var fragment$f = "uniform samplerCube tCube;\nuniform float tFlip;\nuniform float opacity;\nvarying vec3 vWorldDirection;\nvoid main() {\n	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );\n	gl_FragColor = texColor;\n	gl_FragColor.a *= opacity;\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n}";
var vertex$e = "#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvarying vec2 vHighPrecisionZW;\nvoid main() {\n	#include <uv_vertex>\n	#include <batching_vertex>\n	#include <skinbase_vertex>\n	#include <morphinstance_vertex>\n	#ifdef USE_DISPLACEMENTMAP\n		#include <beginnormal_vertex>\n		#include <morphnormal_vertex>\n		#include <skinnormal_vertex>\n	#endif\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	vHighPrecisionZW = gl_Position.zw;\n}";
var fragment$e = "#if DEPTH_PACKING == 3200\n	uniform float opacity;\n#endif\n#include <common>\n#include <packing>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvarying vec2 vHighPrecisionZW;\nvoid main() {\n	vec4 diffuseColor = vec4( 1.0 );\n	#include <clipping_planes_fragment>\n	#if DEPTH_PACKING == 3200\n		diffuseColor.a = opacity;\n	#endif\n	#include <map_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <logdepthbuf_fragment>\n	float fragCoordZ = 0.5 * vHighPrecisionZW[0] / vHighPrecisionZW[1] + 0.5;\n	#if DEPTH_PACKING == 3200\n		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );\n	#elif DEPTH_PACKING == 3201\n		gl_FragColor = packDepthToRGBA( fragCoordZ );\n	#elif DEPTH_PACKING == 3202\n		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );\n	#elif DEPTH_PACKING == 3203\n		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );\n	#endif\n}";
var vertex$d = "#define DISTANCE\nvarying vec3 vWorldPosition;\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <batching_vertex>\n	#include <skinbase_vertex>\n	#include <morphinstance_vertex>\n	#ifdef USE_DISPLACEMENTMAP\n		#include <beginnormal_vertex>\n		#include <morphnormal_vertex>\n		#include <skinnormal_vertex>\n	#endif\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <worldpos_vertex>\n	#include <clipping_planes_vertex>\n	vWorldPosition = worldPosition.xyz;\n}";
var fragment$d = "#define DISTANCE\nuniform vec3 referencePosition;\nuniform float nearDistance;\nuniform float farDistance;\nvarying vec3 vWorldPosition;\n#include <common>\n#include <packing>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main () {\n	vec4 diffuseColor = vec4( 1.0 );\n	#include <clipping_planes_fragment>\n	#include <map_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	float dist = length( vWorldPosition - referencePosition );\n	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );\n	dist = saturate( dist );\n	gl_FragColor = packDepthToRGBA( dist );\n}";
var vertex$c = "varying vec3 vWorldDirection;\n#include <common>\nvoid main() {\n	vWorldDirection = transformDirection( position, modelMatrix );\n	#include <begin_vertex>\n	#include <project_vertex>\n}";
var fragment$c = "uniform sampler2D tEquirect;\nvarying vec3 vWorldDirection;\n#include <common>\nvoid main() {\n	vec3 direction = normalize( vWorldDirection );\n	vec2 sampleUV = equirectUv( direction );\n	gl_FragColor = texture2D( tEquirect, sampleUV );\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n}";
var vertex$b = "uniform float scale;\nattribute float lineDistance;\nvarying float vLineDistance;\n#include <common>\n#include <uv_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	vLineDistance = scale * lineDistance;\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	#include <fog_vertex>\n}";
var fragment$b = "uniform vec3 diffuse;\nuniform float opacity;\nuniform float dashSize;\nuniform float totalSize;\nvarying float vLineDistance;\n#include <common>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	if ( mod( vLineDistance, totalSize ) > dashSize ) {\n		discard;\n	}\n	vec3 outgoingLight = vec3( 0.0 );\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	outgoingLight = diffuseColor.rgb;\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n}";
var vertex$a = "#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <envmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )\n		#include <beginnormal_vertex>\n		#include <morphnormal_vertex>\n		#include <skinbase_vertex>\n		#include <skinnormal_vertex>\n		#include <defaultnormal_vertex>\n	#endif\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	#include <worldpos_vertex>\n	#include <envmap_vertex>\n	#include <fog_vertex>\n}";
var fragment$a = "uniform vec3 diffuse;\nuniform float opacity;\n#ifndef FLAT_SHADED\n	varying vec3 vNormal;\n#endif\n#include <common>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <aomap_pars_fragment>\n#include <lightmap_pars_fragment>\n#include <envmap_common_pars_fragment>\n#include <envmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <specularmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <specularmap_fragment>\n	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n	#ifdef USE_LIGHTMAP\n		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );\n		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;\n	#else\n		reflectedLight.indirectDiffuse += vec3( 1.0 );\n	#endif\n	#include <aomap_fragment>\n	reflectedLight.indirectDiffuse *= diffuseColor.rgb;\n	vec3 outgoingLight = reflectedLight.indirectDiffuse;\n	#include <envmap_fragment>\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$9 = "#define LAMBERT\nvarying vec3 vViewPosition;\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <envmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <shadowmap_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	vViewPosition = - mvPosition.xyz;\n	#include <worldpos_vertex>\n	#include <envmap_vertex>\n	#include <shadowmap_vertex>\n	#include <fog_vertex>\n}";
var fragment$9 = "#define LAMBERT\nuniform vec3 diffuse;\nuniform vec3 emissive;\nuniform float opacity;\n#include <common>\n#include <packing>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <aomap_pars_fragment>\n#include <lightmap_pars_fragment>\n#include <emissivemap_pars_fragment>\n#include <envmap_common_pars_fragment>\n#include <envmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <bsdfs>\n#include <lights_pars_begin>\n#include <normal_pars_fragment>\n#include <lights_lambert_pars_fragment>\n#include <shadowmap_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <specularmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n	vec3 totalEmissiveRadiance = emissive;\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <specularmap_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	#include <emissivemap_fragment>\n	#include <lights_lambert_fragment>\n	#include <lights_fragment_begin>\n	#include <lights_fragment_maps>\n	#include <lights_fragment_end>\n	#include <aomap_fragment>\n	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;\n	#include <envmap_fragment>\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$8 = "#define MATCAP\nvarying vec3 vViewPosition;\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <color_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <fog_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	#include <fog_vertex>\n	vViewPosition = - mvPosition.xyz;\n}";
var fragment$8 = "#define MATCAP\nuniform vec3 diffuse;\nuniform float opacity;\nuniform sampler2D matcap;\nvarying vec3 vViewPosition;\n#include <common>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <fog_pars_fragment>\n#include <normal_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	vec3 viewDir = normalize( vViewPosition );\n	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );\n	vec3 y = cross( viewDir, x );\n	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;\n	#ifdef USE_MATCAP\n		vec4 matcapColor = texture2D( matcap, uv );\n	#else\n		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );\n	#endif\n	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$7 = "#define NORMAL\n#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )\n	varying vec3 vViewPosition;\n#endif\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphinstance_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )\n	vViewPosition = - mvPosition.xyz;\n#endif\n}";
var fragment$7 = "#define NORMAL\nuniform float opacity;\n#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )\n	varying vec3 vViewPosition;\n#endif\n#include <packing>\n#include <uv_pars_fragment>\n#include <normal_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );\n	#include <clipping_planes_fragment>\n	#include <logdepthbuf_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	gl_FragColor = vec4( packNormalToRGB( normal ), diffuseColor.a );\n	#ifdef OPAQUE\n		gl_FragColor.a = 1.0;\n	#endif\n}";
var vertex$6 = "#define PHONG\nvarying vec3 vViewPosition;\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <envmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <shadowmap_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphinstance_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	vViewPosition = - mvPosition.xyz;\n	#include <worldpos_vertex>\n	#include <envmap_vertex>\n	#include <shadowmap_vertex>\n	#include <fog_vertex>\n}";
var fragment$6 = "#define PHONG\nuniform vec3 diffuse;\nuniform vec3 emissive;\nuniform vec3 specular;\nuniform float shininess;\nuniform float opacity;\n#include <common>\n#include <packing>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <aomap_pars_fragment>\n#include <lightmap_pars_fragment>\n#include <emissivemap_pars_fragment>\n#include <envmap_common_pars_fragment>\n#include <envmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <bsdfs>\n#include <lights_pars_begin>\n#include <normal_pars_fragment>\n#include <lights_phong_pars_fragment>\n#include <shadowmap_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <specularmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n	vec3 totalEmissiveRadiance = emissive;\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <specularmap_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	#include <emissivemap_fragment>\n	#include <lights_phong_fragment>\n	#include <lights_fragment_begin>\n	#include <lights_fragment_maps>\n	#include <lights_fragment_end>\n	#include <aomap_fragment>\n	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;\n	#include <envmap_fragment>\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$5 = "#define STANDARD\nvarying vec3 vViewPosition;\n#ifdef USE_TRANSMISSION\n	varying vec3 vWorldPosition;\n#endif\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <shadowmap_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	vViewPosition = - mvPosition.xyz;\n	#include <worldpos_vertex>\n	#include <shadowmap_vertex>\n	#include <fog_vertex>\n#ifdef USE_TRANSMISSION\n	vWorldPosition = worldPosition.xyz;\n#endif\n}";
var fragment$5 = "#define STANDARD\n#ifdef PHYSICAL\n	#define IOR\n	#define USE_SPECULAR\n#endif\nuniform vec3 diffuse;\nuniform vec3 emissive;\nuniform float roughness;\nuniform float metalness;\nuniform float opacity;\n#ifdef IOR\n	uniform float ior;\n#endif\n#ifdef USE_SPECULAR\n	uniform float specularIntensity;\n	uniform vec3 specularColor;\n	#ifdef USE_SPECULAR_COLORMAP\n		uniform sampler2D specularColorMap;\n	#endif\n	#ifdef USE_SPECULAR_INTENSITYMAP\n		uniform sampler2D specularIntensityMap;\n	#endif\n#endif\n#ifdef USE_CLEARCOAT\n	uniform float clearcoat;\n	uniform float clearcoatRoughness;\n#endif\n#ifdef USE_DISPERSION\n	uniform float dispersion;\n#endif\n#ifdef USE_IRIDESCENCE\n	uniform float iridescence;\n	uniform float iridescenceIOR;\n	uniform float iridescenceThicknessMinimum;\n	uniform float iridescenceThicknessMaximum;\n#endif\n#ifdef USE_SHEEN\n	uniform vec3 sheenColor;\n	uniform float sheenRoughness;\n	#ifdef USE_SHEEN_COLORMAP\n		uniform sampler2D sheenColorMap;\n	#endif\n	#ifdef USE_SHEEN_ROUGHNESSMAP\n		uniform sampler2D sheenRoughnessMap;\n	#endif\n#endif\n#ifdef USE_ANISOTROPY\n	uniform vec2 anisotropyVector;\n	#ifdef USE_ANISOTROPYMAP\n		uniform sampler2D anisotropyMap;\n	#endif\n#endif\nvarying vec3 vViewPosition;\n#include <common>\n#include <packing>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <aomap_pars_fragment>\n#include <lightmap_pars_fragment>\n#include <emissivemap_pars_fragment>\n#include <iridescence_fragment>\n#include <cube_uv_reflection_fragment>\n#include <envmap_common_pars_fragment>\n#include <envmap_physical_pars_fragment>\n#include <fog_pars_fragment>\n#include <lights_pars_begin>\n#include <normal_pars_fragment>\n#include <lights_physical_pars_fragment>\n#include <transmission_pars_fragment>\n#include <shadowmap_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <clearcoat_pars_fragment>\n#include <iridescence_pars_fragment>\n#include <roughnessmap_pars_fragment>\n#include <metalnessmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n	vec3 totalEmissiveRadiance = emissive;\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <roughnessmap_fragment>\n	#include <metalnessmap_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	#include <clearcoat_normal_fragment_begin>\n	#include <clearcoat_normal_fragment_maps>\n	#include <emissivemap_fragment>\n	#include <lights_physical_fragment>\n	#include <lights_fragment_begin>\n	#include <lights_fragment_maps>\n	#include <lights_fragment_end>\n	#include <aomap_fragment>\n	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;\n	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;\n	#include <transmission_fragment>\n	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;\n	#ifdef USE_SHEEN\n		float sheenEnergyComp = 1.0 - 0.157 * max3( material.sheenColor );\n		outgoingLight = outgoingLight * sheenEnergyComp + sheenSpecularDirect + sheenSpecularIndirect;\n	#endif\n	#ifdef USE_CLEARCOAT\n		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );\n		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );\n		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;\n	#endif\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$4 = "#define TOON\nvarying vec3 vViewPosition;\n#include <common>\n#include <batching_pars_vertex>\n#include <uv_pars_vertex>\n#include <displacementmap_pars_vertex>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <normal_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <shadowmap_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <normal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <displacementmap_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	vViewPosition = - mvPosition.xyz;\n	#include <worldpos_vertex>\n	#include <shadowmap_vertex>\n	#include <fog_vertex>\n}";
var fragment$4 = "#define TOON\nuniform vec3 diffuse;\nuniform vec3 emissive;\nuniform float opacity;\n#include <common>\n#include <packing>\n#include <dithering_pars_fragment>\n#include <color_pars_fragment>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <aomap_pars_fragment>\n#include <lightmap_pars_fragment>\n#include <emissivemap_pars_fragment>\n#include <gradientmap_pars_fragment>\n#include <fog_pars_fragment>\n#include <bsdfs>\n#include <lights_pars_begin>\n#include <normal_pars_fragment>\n#include <lights_toon_pars_fragment>\n#include <shadowmap_pars_fragment>\n#include <bumpmap_pars_fragment>\n#include <normalmap_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );\n	vec3 totalEmissiveRadiance = emissive;\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <color_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	#include <normal_fragment_begin>\n	#include <normal_fragment_maps>\n	#include <emissivemap_fragment>\n	#include <lights_toon_fragment>\n	#include <lights_fragment_begin>\n	#include <lights_fragment_maps>\n	#include <lights_fragment_end>\n	#include <aomap_fragment>\n	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n	#include <dithering_fragment>\n}";
var vertex$3 = "uniform float size;\nuniform float scale;\n#include <common>\n#include <color_pars_vertex>\n#include <fog_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\n#ifdef USE_POINTS_UV\n	varying vec2 vUv;\n	uniform mat3 uvTransform;\n#endif\nvoid main() {\n	#ifdef USE_POINTS_UV\n		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;\n	#endif\n	#include <color_vertex>\n	#include <morphinstance_vertex>\n	#include <morphcolor_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <project_vertex>\n	gl_PointSize = size;\n	#ifdef USE_SIZEATTENUATION\n		bool isPerspective = isPerspectiveMatrix( projectionMatrix );\n		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );\n	#endif\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	#include <worldpos_vertex>\n	#include <fog_vertex>\n}";
var fragment$3 = "uniform vec3 diffuse;\nuniform float opacity;\n#include <common>\n#include <color_pars_fragment>\n#include <map_particle_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	vec3 outgoingLight = vec3( 0.0 );\n	#include <logdepthbuf_fragment>\n	#include <map_particle_fragment>\n	#include <color_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	outgoingLight = diffuseColor.rgb;\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n	#include <premultiplied_alpha_fragment>\n}";
var vertex$2 = "#include <common>\n#include <batching_pars_vertex>\n#include <fog_pars_vertex>\n#include <morphtarget_pars_vertex>\n#include <skinning_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <shadowmap_pars_vertex>\nvoid main() {\n	#include <batching_vertex>\n	#include <beginnormal_vertex>\n	#include <morphinstance_vertex>\n	#include <morphnormal_vertex>\n	#include <skinbase_vertex>\n	#include <skinnormal_vertex>\n	#include <defaultnormal_vertex>\n	#include <begin_vertex>\n	#include <morphtarget_vertex>\n	#include <skinning_vertex>\n	#include <project_vertex>\n	#include <logdepthbuf_vertex>\n	#include <worldpos_vertex>\n	#include <shadowmap_vertex>\n	#include <fog_vertex>\n}";
var fragment$2 = "uniform vec3 color;\nuniform float opacity;\n#include <common>\n#include <packing>\n#include <fog_pars_fragment>\n#include <bsdfs>\n#include <lights_pars_begin>\n#include <logdepthbuf_pars_fragment>\n#include <shadowmap_pars_fragment>\n#include <shadowmask_pars_fragment>\nvoid main() {\n	#include <logdepthbuf_fragment>\n	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n}";
var vertex$1 = "uniform float rotation;\nuniform vec2 center;\n#include <common>\n#include <uv_pars_vertex>\n#include <fog_pars_vertex>\n#include <logdepthbuf_pars_vertex>\n#include <clipping_planes_pars_vertex>\nvoid main() {\n	#include <uv_vertex>\n	vec4 mvPosition = modelViewMatrix[ 3 ];\n	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );\n	#ifndef USE_SIZEATTENUATION\n		bool isPerspective = isPerspectiveMatrix( projectionMatrix );\n		if ( isPerspective ) scale *= - mvPosition.z;\n	#endif\n	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;\n	vec2 rotatedPosition;\n	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;\n	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;\n	mvPosition.xy += rotatedPosition;\n	gl_Position = projectionMatrix * mvPosition;\n	#include <logdepthbuf_vertex>\n	#include <clipping_planes_vertex>\n	#include <fog_vertex>\n}";
var fragment$1 = "uniform vec3 diffuse;\nuniform float opacity;\n#include <common>\n#include <uv_pars_fragment>\n#include <map_pars_fragment>\n#include <alphamap_pars_fragment>\n#include <alphatest_pars_fragment>\n#include <alphahash_pars_fragment>\n#include <fog_pars_fragment>\n#include <logdepthbuf_pars_fragment>\n#include <clipping_planes_pars_fragment>\nvoid main() {\n	vec4 diffuseColor = vec4( diffuse, opacity );\n	#include <clipping_planes_fragment>\n	vec3 outgoingLight = vec3( 0.0 );\n	#include <logdepthbuf_fragment>\n	#include <map_fragment>\n	#include <alphamap_fragment>\n	#include <alphatest_fragment>\n	#include <alphahash_fragment>\n	outgoingLight = diffuseColor.rgb;\n	#include <opaque_fragment>\n	#include <tonemapping_fragment>\n	#include <colorspace_fragment>\n	#include <fog_fragment>\n}";
var ShaderChunk = {
  alphahash_fragment,
  alphahash_pars_fragment,
  alphamap_fragment,
  alphamap_pars_fragment,
  alphatest_fragment,
  alphatest_pars_fragment,
  aomap_fragment,
  aomap_pars_fragment,
  batching_pars_vertex,
  batching_vertex,
  begin_vertex,
  beginnormal_vertex,
  bsdfs,
  iridescence_fragment,
  bumpmap_pars_fragment,
  clipping_planes_fragment,
  clipping_planes_pars_fragment,
  clipping_planes_pars_vertex,
  clipping_planes_vertex,
  color_fragment,
  color_pars_fragment,
  color_pars_vertex,
  color_vertex,
  common,
  cube_uv_reflection_fragment,
  defaultnormal_vertex,
  displacementmap_pars_vertex,
  displacementmap_vertex,
  emissivemap_fragment,
  emissivemap_pars_fragment,
  colorspace_fragment,
  colorspace_pars_fragment,
  envmap_fragment,
  envmap_common_pars_fragment,
  envmap_pars_fragment,
  envmap_pars_vertex,
  envmap_physical_pars_fragment,
  envmap_vertex,
  fog_vertex,
  fog_pars_vertex,
  fog_fragment,
  fog_pars_fragment,
  gradientmap_pars_fragment,
  lightmap_pars_fragment,
  lights_lambert_fragment,
  lights_lambert_pars_fragment,
  lights_pars_begin,
  lights_toon_fragment,
  lights_toon_pars_fragment,
  lights_phong_fragment,
  lights_phong_pars_fragment,
  lights_physical_fragment,
  lights_physical_pars_fragment,
  lights_fragment_begin,
  lights_fragment_maps,
  lights_fragment_end,
  logdepthbuf_fragment,
  logdepthbuf_pars_fragment,
  logdepthbuf_pars_vertex,
  logdepthbuf_vertex,
  map_fragment,
  map_pars_fragment,
  map_particle_fragment,
  map_particle_pars_fragment,
  metalnessmap_fragment,
  metalnessmap_pars_fragment,
  morphinstance_vertex,
  morphcolor_vertex,
  morphnormal_vertex,
  morphtarget_pars_vertex,
  morphtarget_vertex,
  normal_fragment_begin,
  normal_fragment_maps,
  normal_pars_fragment,
  normal_pars_vertex,
  normal_vertex,
  normalmap_pars_fragment,
  clearcoat_normal_fragment_begin,
  clearcoat_normal_fragment_maps,
  clearcoat_pars_fragment,
  iridescence_pars_fragment,
  opaque_fragment,
  packing,
  premultiplied_alpha_fragment,
  project_vertex,
  dithering_fragment,
  dithering_pars_fragment,
  roughnessmap_fragment,
  roughnessmap_pars_fragment,
  shadowmap_pars_fragment,
  shadowmap_pars_vertex,
  shadowmap_vertex,
  shadowmask_pars_fragment,
  skinbase_vertex,
  skinning_pars_vertex,
  skinning_vertex,
  skinnormal_vertex,
  specularmap_fragment,
  specularmap_pars_fragment,
  tonemapping_fragment,
  tonemapping_pars_fragment,
  transmission_fragment,
  transmission_pars_fragment,
  uv_pars_fragment,
  uv_pars_vertex,
  uv_vertex,
  worldpos_vertex,
  background_vert: vertex$h,
  background_frag: fragment$h,
  backgroundCube_vert: vertex$g,
  backgroundCube_frag: fragment$g,
  cube_vert: vertex$f,
  cube_frag: fragment$f,
  depth_vert: vertex$e,
  depth_frag: fragment$e,
  distanceRGBA_vert: vertex$d,
  distanceRGBA_frag: fragment$d,
  equirect_vert: vertex$c,
  equirect_frag: fragment$c,
  linedashed_vert: vertex$b,
  linedashed_frag: fragment$b,
  meshbasic_vert: vertex$a,
  meshbasic_frag: fragment$a,
  meshlambert_vert: vertex$9,
  meshlambert_frag: fragment$9,
  meshmatcap_vert: vertex$8,
  meshmatcap_frag: fragment$8,
  meshnormal_vert: vertex$7,
  meshnormal_frag: fragment$7,
  meshphong_vert: vertex$6,
  meshphong_frag: fragment$6,
  meshphysical_vert: vertex$5,
  meshphysical_frag: fragment$5,
  meshtoon_vert: vertex$4,
  meshtoon_frag: fragment$4,
  points_vert: vertex$3,
  points_frag: fragment$3,
  shadow_vert: vertex$2,
  shadow_frag: fragment$2,
  sprite_vert: vertex$1,
  sprite_frag: fragment$1
};
var UniformsLib = {
  common: {
    diffuse: { value: /* @__PURE__ */ new Color(16777215) },
    opacity: { value: 1 },
    map: { value: null },
    mapTransform: { value: /* @__PURE__ */ new Matrix3() },
    alphaMap: { value: null },
    alphaMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    alphaTest: { value: 0 }
  },
  specularmap: {
    specularMap: { value: null },
    specularMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  envmap: {
    envMap: { value: null },
    envMapRotation: { value: /* @__PURE__ */ new Matrix3() },
    flipEnvMap: { value: -1 },
    reflectivity: { value: 1 },
    // basic, lambert, phong
    ior: { value: 1.5 },
    // physical
    refractionRatio: { value: 0.98 }
    // basic, lambert, phong
  },
  aomap: {
    aoMap: { value: null },
    aoMapIntensity: { value: 1 },
    aoMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  lightmap: {
    lightMap: { value: null },
    lightMapIntensity: { value: 1 },
    lightMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  bumpmap: {
    bumpMap: { value: null },
    bumpMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    bumpScale: { value: 1 }
  },
  normalmap: {
    normalMap: { value: null },
    normalMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    normalScale: { value: /* @__PURE__ */ new Vector2(1, 1) }
  },
  displacementmap: {
    displacementMap: { value: null },
    displacementMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    displacementScale: { value: 1 },
    displacementBias: { value: 0 }
  },
  emissivemap: {
    emissiveMap: { value: null },
    emissiveMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  metalnessmap: {
    metalnessMap: { value: null },
    metalnessMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  roughnessmap: {
    roughnessMap: { value: null },
    roughnessMapTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  gradientmap: {
    gradientMap: { value: null }
  },
  fog: {
    fogDensity: { value: 25e-5 },
    fogNear: { value: 1 },
    fogFar: { value: 2e3 },
    fogColor: { value: /* @__PURE__ */ new Color(16777215) }
  },
  lights: {
    ambientLightColor: { value: [] },
    lightProbe: { value: [] },
    directionalLights: { value: [], properties: {
      direction: {},
      color: {}
    } },
    directionalLightShadows: { value: [], properties: {
      shadowIntensity: 1,
      shadowBias: {},
      shadowNormalBias: {},
      shadowRadius: {},
      shadowMapSize: {}
    } },
    directionalShadowMap: { value: [] },
    directionalShadowMatrix: { value: [] },
    spotLights: { value: [], properties: {
      color: {},
      position: {},
      direction: {},
      distance: {},
      coneCos: {},
      penumbraCos: {},
      decay: {}
    } },
    spotLightShadows: { value: [], properties: {
      shadowIntensity: 1,
      shadowBias: {},
      shadowNormalBias: {},
      shadowRadius: {},
      shadowMapSize: {}
    } },
    spotLightMap: { value: [] },
    spotShadowMap: { value: [] },
    spotLightMatrix: { value: [] },
    pointLights: { value: [], properties: {
      color: {},
      position: {},
      decay: {},
      distance: {}
    } },
    pointLightShadows: { value: [], properties: {
      shadowIntensity: 1,
      shadowBias: {},
      shadowNormalBias: {},
      shadowRadius: {},
      shadowMapSize: {},
      shadowCameraNear: {},
      shadowCameraFar: {}
    } },
    pointShadowMap: { value: [] },
    pointShadowMatrix: { value: [] },
    hemisphereLights: { value: [], properties: {
      direction: {},
      skyColor: {},
      groundColor: {}
    } },
    // TODO (abelnation): RectAreaLight BRDF data needs to be moved from example to main src
    rectAreaLights: { value: [], properties: {
      color: {},
      position: {},
      width: {},
      height: {}
    } },
    ltc_1: { value: null },
    ltc_2: { value: null }
  },
  points: {
    diffuse: { value: /* @__PURE__ */ new Color(16777215) },
    opacity: { value: 1 },
    size: { value: 1 },
    scale: { value: 1 },
    map: { value: null },
    alphaMap: { value: null },
    alphaMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    alphaTest: { value: 0 },
    uvTransform: { value: /* @__PURE__ */ new Matrix3() }
  },
  sprite: {
    diffuse: { value: /* @__PURE__ */ new Color(16777215) },
    opacity: { value: 1 },
    center: { value: /* @__PURE__ */ new Vector2(0.5, 0.5) },
    rotation: { value: 0 },
    map: { value: null },
    mapTransform: { value: /* @__PURE__ */ new Matrix3() },
    alphaMap: { value: null },
    alphaMapTransform: { value: /* @__PURE__ */ new Matrix3() },
    alphaTest: { value: 0 }
  }
};
var ShaderLib = {
  basic: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.specularmap,
      UniformsLib.envmap,
      UniformsLib.aomap,
      UniformsLib.lightmap,
      UniformsLib.fog
    ]),
    vertexShader: ShaderChunk.meshbasic_vert,
    fragmentShader: ShaderChunk.meshbasic_frag
  },
  lambert: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.specularmap,
      UniformsLib.envmap,
      UniformsLib.aomap,
      UniformsLib.lightmap,
      UniformsLib.emissivemap,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      UniformsLib.fog,
      UniformsLib.lights,
      {
        emissive: { value: /* @__PURE__ */ new Color(0) }
      }
    ]),
    vertexShader: ShaderChunk.meshlambert_vert,
    fragmentShader: ShaderChunk.meshlambert_frag
  },
  phong: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.specularmap,
      UniformsLib.envmap,
      UniformsLib.aomap,
      UniformsLib.lightmap,
      UniformsLib.emissivemap,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      UniformsLib.fog,
      UniformsLib.lights,
      {
        emissive: { value: /* @__PURE__ */ new Color(0) },
        specular: { value: /* @__PURE__ */ new Color(1118481) },
        shininess: { value: 30 }
      }
    ]),
    vertexShader: ShaderChunk.meshphong_vert,
    fragmentShader: ShaderChunk.meshphong_frag
  },
  standard: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.envmap,
      UniformsLib.aomap,
      UniformsLib.lightmap,
      UniformsLib.emissivemap,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      UniformsLib.roughnessmap,
      UniformsLib.metalnessmap,
      UniformsLib.fog,
      UniformsLib.lights,
      {
        emissive: { value: /* @__PURE__ */ new Color(0) },
        roughness: { value: 1 },
        metalness: { value: 0 },
        envMapIntensity: { value: 1 }
      }
    ]),
    vertexShader: ShaderChunk.meshphysical_vert,
    fragmentShader: ShaderChunk.meshphysical_frag
  },
  toon: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.aomap,
      UniformsLib.lightmap,
      UniformsLib.emissivemap,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      UniformsLib.gradientmap,
      UniformsLib.fog,
      UniformsLib.lights,
      {
        emissive: { value: /* @__PURE__ */ new Color(0) }
      }
    ]),
    vertexShader: ShaderChunk.meshtoon_vert,
    fragmentShader: ShaderChunk.meshtoon_frag
  },
  matcap: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      UniformsLib.fog,
      {
        matcap: { value: null }
      }
    ]),
    vertexShader: ShaderChunk.meshmatcap_vert,
    fragmentShader: ShaderChunk.meshmatcap_frag
  },
  points: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.points,
      UniformsLib.fog
    ]),
    vertexShader: ShaderChunk.points_vert,
    fragmentShader: ShaderChunk.points_frag
  },
  dashed: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.fog,
      {
        scale: { value: 1 },
        dashSize: { value: 1 },
        totalSize: { value: 2 }
      }
    ]),
    vertexShader: ShaderChunk.linedashed_vert,
    fragmentShader: ShaderChunk.linedashed_frag
  },
  depth: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.displacementmap
    ]),
    vertexShader: ShaderChunk.depth_vert,
    fragmentShader: ShaderChunk.depth_frag
  },
  normal: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.bumpmap,
      UniformsLib.normalmap,
      UniformsLib.displacementmap,
      {
        opacity: { value: 1 }
      }
    ]),
    vertexShader: ShaderChunk.meshnormal_vert,
    fragmentShader: ShaderChunk.meshnormal_frag
  },
  sprite: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.sprite,
      UniformsLib.fog
    ]),
    vertexShader: ShaderChunk.sprite_vert,
    fragmentShader: ShaderChunk.sprite_frag
  },
  background: {
    uniforms: {
      uvTransform: { value: /* @__PURE__ */ new Matrix3() },
      t2D: { value: null },
      backgroundIntensity: { value: 1 }
    },
    vertexShader: ShaderChunk.background_vert,
    fragmentShader: ShaderChunk.background_frag
  },
  backgroundCube: {
    uniforms: {
      envMap: { value: null },
      flipEnvMap: { value: -1 },
      backgroundBlurriness: { value: 0 },
      backgroundIntensity: { value: 1 },
      backgroundRotation: { value: /* @__PURE__ */ new Matrix3() }
    },
    vertexShader: ShaderChunk.backgroundCube_vert,
    fragmentShader: ShaderChunk.backgroundCube_frag
  },
  cube: {
    uniforms: {
      tCube: { value: null },
      tFlip: { value: -1 },
      opacity: { value: 1 }
    },
    vertexShader: ShaderChunk.cube_vert,
    fragmentShader: ShaderChunk.cube_frag
  },
  equirect: {
    uniforms: {
      tEquirect: { value: null }
    },
    vertexShader: ShaderChunk.equirect_vert,
    fragmentShader: ShaderChunk.equirect_frag
  },
  distanceRGBA: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.common,
      UniformsLib.displacementmap,
      {
        referencePosition: { value: /* @__PURE__ */ new Vector3() },
        nearDistance: { value: 1 },
        farDistance: { value: 1e3 }
      }
    ]),
    vertexShader: ShaderChunk.distanceRGBA_vert,
    fragmentShader: ShaderChunk.distanceRGBA_frag
  },
  shadow: {
    uniforms: /* @__PURE__ */ mergeUniforms([
      UniformsLib.lights,
      UniformsLib.fog,
      {
        color: { value: /* @__PURE__ */ new Color(0) },
        opacity: { value: 1 }
      }
    ]),
    vertexShader: ShaderChunk.shadow_vert,
    fragmentShader: ShaderChunk.shadow_frag
  }
};
ShaderLib.physical = {
  uniforms: /* @__PURE__ */ mergeUniforms([
    ShaderLib.standard.uniforms,
    {
      clearcoat: { value: 0 },
      clearcoatMap: { value: null },
      clearcoatMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      clearcoatNormalMap: { value: null },
      clearcoatNormalMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      clearcoatNormalScale: { value: /* @__PURE__ */ new Vector2(1, 1) },
      clearcoatRoughness: { value: 0 },
      clearcoatRoughnessMap: { value: null },
      clearcoatRoughnessMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      dispersion: { value: 0 },
      iridescence: { value: 0 },
      iridescenceMap: { value: null },
      iridescenceMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      iridescenceIOR: { value: 1.3 },
      iridescenceThicknessMinimum: { value: 100 },
      iridescenceThicknessMaximum: { value: 400 },
      iridescenceThicknessMap: { value: null },
      iridescenceThicknessMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      sheen: { value: 0 },
      sheenColor: { value: /* @__PURE__ */ new Color(0) },
      sheenColorMap: { value: null },
      sheenColorMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      sheenRoughness: { value: 1 },
      sheenRoughnessMap: { value: null },
      sheenRoughnessMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      transmission: { value: 0 },
      transmissionMap: { value: null },
      transmissionMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      transmissionSamplerSize: { value: /* @__PURE__ */ new Vector2() },
      transmissionSamplerMap: { value: null },
      thickness: { value: 0 },
      thicknessMap: { value: null },
      thicknessMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      attenuationDistance: { value: 0 },
      attenuationColor: { value: /* @__PURE__ */ new Color(0) },
      specularColor: { value: /* @__PURE__ */ new Color(1, 1, 1) },
      specularColorMap: { value: null },
      specularColorMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      specularIntensity: { value: 1 },
      specularIntensityMap: { value: null },
      specularIntensityMapTransform: { value: /* @__PURE__ */ new Matrix3() },
      anisotropyVector: { value: /* @__PURE__ */ new Vector2() },
      anisotropyMap: { value: null },
      anisotropyMapTransform: { value: /* @__PURE__ */ new Matrix3() }
    }
  ]),
  vertexShader: ShaderChunk.meshphysical_vert,
  fragmentShader: ShaderChunk.meshphysical_frag
};
var PHI = (1 + Math.sqrt(5)) / 2;
var INV_PHI = 1 / PHI;
var _axisDirections = [
  /* @__PURE__ */ new Vector3(-PHI, INV_PHI, 0),
  /* @__PURE__ */ new Vector3(PHI, INV_PHI, 0),
  /* @__PURE__ */ new Vector3(-INV_PHI, 0, PHI),
  /* @__PURE__ */ new Vector3(INV_PHI, 0, PHI),
  /* @__PURE__ */ new Vector3(0, PHI, -INV_PHI),
  /* @__PURE__ */ new Vector3(0, PHI, INV_PHI),
  /* @__PURE__ */ new Vector3(-1, 1, -1),
  /* @__PURE__ */ new Vector3(1, 1, -1),
  /* @__PURE__ */ new Vector3(-1, 1, 1),
  /* @__PURE__ */ new Vector3(1, 1, 1)
];
var mat4array = new Float32Array(16);
var mat3array = new Float32Array(9);
var mat2array = new Float32Array(4);
var reversedFuncs = {
  [NeverDepth]: AlwaysDepth,
  [LessDepth]: GreaterDepth,
  [EqualDepth]: NotEqualDepth,
  [LessEqualDepth]: GreaterEqualDepth,
  [AlwaysDepth]: NeverDepth,
  [GreaterDepth]: LessDepth,
  [NotEqualDepth]: EqualDepth,
  [GreaterEqualDepth]: LessEqualDepth
};
var DataTexture = class extends Texture {
  constructor(data2 = null, width = 1, height = 1, format, type, mapping, wrapS, wrapT, magFilter = NearestFilter, minFilter = NearestFilter, anisotropy, colorSpace) {
    super(null, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy, colorSpace);
    this.isDataTexture = true;
    this.image = { data: data2, width, height };
    this.generateMipmaps = false;
    this.flipY = false;
    this.unpackAlignment = 1;
  }
};
var CanvasTexture = class extends Texture {
  constructor(canvas, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy) {
    super(canvas, mapping, wrapS, wrapT, magFilter, minFilter, format, type, anisotropy);
    this.isCanvasTexture = true;
    this.needsUpdate = true;
  }
};
var Curve = class {
  constructor() {
    this.type = "Curve";
    this.arcLengthDivisions = 200;
  }
  // Virtual base class method to overwrite and implement in subclasses
  //	- t [0 .. 1]
  getPoint() {
    console.warn("THREE.Curve: .getPoint() not implemented.");
    return null;
  }
  // Get point at relative position in curve according to arc length
  // - u [0 .. 1]
  getPointAt(u, optionalTarget) {
    const t = this.getUtoTmapping(u);
    return this.getPoint(t, optionalTarget);
  }
  // Get sequence of points using getPoint( t )
  getPoints(divisions = 5) {
    const points = [];
    for (let d = 0; d <= divisions; d++) {
      points.push(this.getPoint(d / divisions));
    }
    return points;
  }
  // Get sequence of points using getPointAt( u )
  getSpacedPoints(divisions = 5) {
    const points = [];
    for (let d = 0; d <= divisions; d++) {
      points.push(this.getPointAt(d / divisions));
    }
    return points;
  }
  // Get total curve arc length
  getLength() {
    const lengths = this.getLengths();
    return lengths[lengths.length - 1];
  }
  // Get list of cumulative segment lengths
  getLengths(divisions = this.arcLengthDivisions) {
    if (this.cacheArcLengths && this.cacheArcLengths.length === divisions + 1 && !this.needsUpdate) {
      return this.cacheArcLengths;
    }
    this.needsUpdate = false;
    const cache = [];
    let current, last = this.getPoint(0);
    let sum = 0;
    cache.push(0);
    for (let p = 1; p <= divisions; p++) {
      current = this.getPoint(p / divisions);
      sum += current.distanceTo(last);
      cache.push(sum);
      last = current;
    }
    this.cacheArcLengths = cache;
    return cache;
  }
  updateArcLengths() {
    this.needsUpdate = true;
    this.getLengths();
  }
  // Given u ( 0 .. 1 ), get a t to find p. This gives you points which are equidistant
  getUtoTmapping(u, distance) {
    const arcLengths = this.getLengths();
    let i = 0;
    const il = arcLengths.length;
    let targetArcLength;
    if (distance) {
      targetArcLength = distance;
    } else {
      targetArcLength = u * arcLengths[il - 1];
    }
    let low = 0, high = il - 1, comparison;
    while (low <= high) {
      i = Math.floor(low + (high - low) / 2);
      comparison = arcLengths[i] - targetArcLength;
      if (comparison < 0) {
        low = i + 1;
      } else if (comparison > 0) {
        high = i - 1;
      } else {
        high = i;
        break;
      }
    }
    i = high;
    if (arcLengths[i] === targetArcLength) {
      return i / (il - 1);
    }
    const lengthBefore = arcLengths[i];
    const lengthAfter = arcLengths[i + 1];
    const segmentLength = lengthAfter - lengthBefore;
    const segmentFraction = (targetArcLength - lengthBefore) / segmentLength;
    const t = (i + segmentFraction) / (il - 1);
    return t;
  }
  // Returns a unit vector tangent at t
  // In case any sub curve does not implement its tangent derivation,
  // 2 points a small delta apart will be used to find its gradient
  // which seems to give a reasonable approximation
  getTangent(t, optionalTarget) {
    const delta = 1e-4;
    let t1 = t - delta;
    let t2 = t + delta;
    if (t1 < 0) t1 = 0;
    if (t2 > 1) t2 = 1;
    const pt1 = this.getPoint(t1);
    const pt2 = this.getPoint(t2);
    const tangent = optionalTarget || (pt1.isVector2 ? new Vector2() : new Vector3());
    tangent.copy(pt2).sub(pt1).normalize();
    return tangent;
  }
  getTangentAt(u, optionalTarget) {
    const t = this.getUtoTmapping(u);
    return this.getTangent(t, optionalTarget);
  }
  computeFrenetFrames(segments, closed) {
    const normal = new Vector3();
    const tangents = [];
    const normals = [];
    const binormals = [];
    const vec = new Vector3();
    const mat = new Matrix4();
    for (let i = 0; i <= segments; i++) {
      const u = i / segments;
      tangents[i] = this.getTangentAt(u, new Vector3());
    }
    normals[0] = new Vector3();
    binormals[0] = new Vector3();
    let min = Number.MAX_VALUE;
    const tx = Math.abs(tangents[0].x);
    const ty = Math.abs(tangents[0].y);
    const tz = Math.abs(tangents[0].z);
    if (tx <= min) {
      min = tx;
      normal.set(1, 0, 0);
    }
    if (ty <= min) {
      min = ty;
      normal.set(0, 1, 0);
    }
    if (tz <= min) {
      normal.set(0, 0, 1);
    }
    vec.crossVectors(tangents[0], normal).normalize();
    normals[0].crossVectors(tangents[0], vec);
    binormals[0].crossVectors(tangents[0], normals[0]);
    for (let i = 1; i <= segments; i++) {
      normals[i] = normals[i - 1].clone();
      binormals[i] = binormals[i - 1].clone();
      vec.crossVectors(tangents[i - 1], tangents[i]);
      if (vec.length() > Number.EPSILON) {
        vec.normalize();
        const theta = Math.acos(clamp(tangents[i - 1].dot(tangents[i]), -1, 1));
        normals[i].applyMatrix4(mat.makeRotationAxis(vec, theta));
      }
      binormals[i].crossVectors(tangents[i], normals[i]);
    }
    if (closed === true) {
      let theta = Math.acos(clamp(normals[0].dot(normals[segments]), -1, 1));
      theta /= segments;
      if (tangents[0].dot(vec.crossVectors(normals[0], normals[segments])) > 0) {
        theta = -theta;
      }
      for (let i = 1; i <= segments; i++) {
        normals[i].applyMatrix4(mat.makeRotationAxis(tangents[i], theta * i));
        binormals[i].crossVectors(tangents[i], normals[i]);
      }
    }
    return {
      tangents,
      normals,
      binormals
    };
  }
  clone() {
    return new this.constructor().copy(this);
  }
  copy(source) {
    this.arcLengthDivisions = source.arcLengthDivisions;
    return this;
  }
  toJSON() {
    const data2 = {
      metadata: {
        version: 4.6,
        type: "Curve",
        generator: "Curve.toJSON"
      }
    };
    data2.arcLengthDivisions = this.arcLengthDivisions;
    data2.type = this.type;
    return data2;
  }
  fromJSON(json) {
    this.arcLengthDivisions = json.arcLengthDivisions;
    return this;
  }
};
function CubicPoly() {
  let c0 = 0, c1 = 0, c2 = 0, c3 = 0;
  function init(x0, x1, t0, t1) {
    c0 = x0;
    c1 = t0;
    c2 = -3 * x0 + 3 * x1 - 2 * t0 - t1;
    c3 = 2 * x0 - 2 * x1 + t0 + t1;
  }
  return {
    initCatmullRom: function(x0, x1, x2, x3, tension) {
      init(x1, x2, tension * (x2 - x0), tension * (x3 - x1));
    },
    initNonuniformCatmullRom: function(x0, x1, x2, x3, dt0, dt1, dt2) {
      let t1 = (x1 - x0) / dt0 - (x2 - x0) / (dt0 + dt1) + (x2 - x1) / dt1;
      let t2 = (x2 - x1) / dt1 - (x3 - x1) / (dt1 + dt2) + (x3 - x2) / dt2;
      t1 *= dt1;
      t2 *= dt1;
      init(x1, x2, t1, t2);
    },
    calc: function(t) {
      const t2 = t * t;
      const t3 = t2 * t;
      return c0 + c1 * t + c2 * t2 + c3 * t3;
    }
  };
}
var tmp = /* @__PURE__ */ new Vector3();
var px = /* @__PURE__ */ new CubicPoly();
var py = /* @__PURE__ */ new CubicPoly();
var pz = /* @__PURE__ */ new CubicPoly();
var CatmullRomCurve3 = class extends Curve {
  constructor(points = [], closed = false, curveType = "centripetal", tension = 0.5) {
    super();
    this.isCatmullRomCurve3 = true;
    this.type = "CatmullRomCurve3";
    this.points = points;
    this.closed = closed;
    this.curveType = curveType;
    this.tension = tension;
  }
  getPoint(t, optionalTarget = new Vector3()) {
    const point = optionalTarget;
    const points = this.points;
    const l = points.length;
    const p = (l - (this.closed ? 0 : 1)) * t;
    let intPoint = Math.floor(p);
    let weight = p - intPoint;
    if (this.closed) {
      intPoint += intPoint > 0 ? 0 : (Math.floor(Math.abs(intPoint) / l) + 1) * l;
    } else if (weight === 0 && intPoint === l - 1) {
      intPoint = l - 2;
      weight = 1;
    }
    let p0, p3;
    if (this.closed || intPoint > 0) {
      p0 = points[(intPoint - 1) % l];
    } else {
      tmp.subVectors(points[0], points[1]).add(points[0]);
      p0 = tmp;
    }
    const p1 = points[intPoint % l];
    const p2 = points[(intPoint + 1) % l];
    if (this.closed || intPoint + 2 < l) {
      p3 = points[(intPoint + 2) % l];
    } else {
      tmp.subVectors(points[l - 1], points[l - 2]).add(points[l - 1]);
      p3 = tmp;
    }
    if (this.curveType === "centripetal" || this.curveType === "chordal") {
      const pow = this.curveType === "chordal" ? 0.5 : 0.25;
      let dt0 = Math.pow(p0.distanceToSquared(p1), pow);
      let dt1 = Math.pow(p1.distanceToSquared(p2), pow);
      let dt2 = Math.pow(p2.distanceToSquared(p3), pow);
      if (dt1 < 1e-4) dt1 = 1;
      if (dt0 < 1e-4) dt0 = dt1;
      if (dt2 < 1e-4) dt2 = dt1;
      px.initNonuniformCatmullRom(p0.x, p1.x, p2.x, p3.x, dt0, dt1, dt2);
      py.initNonuniformCatmullRom(p0.y, p1.y, p2.y, p3.y, dt0, dt1, dt2);
      pz.initNonuniformCatmullRom(p0.z, p1.z, p2.z, p3.z, dt0, dt1, dt2);
    } else if (this.curveType === "catmullrom") {
      px.initCatmullRom(p0.x, p1.x, p2.x, p3.x, this.tension);
      py.initCatmullRom(p0.y, p1.y, p2.y, p3.y, this.tension);
      pz.initCatmullRom(p0.z, p1.z, p2.z, p3.z, this.tension);
    }
    point.set(
      px.calc(weight),
      py.calc(weight),
      pz.calc(weight)
    );
    return point;
  }
  copy(source) {
    super.copy(source);
    this.points = [];
    for (let i = 0, l = source.points.length; i < l; i++) {
      const point = source.points[i];
      this.points.push(point.clone());
    }
    this.closed = source.closed;
    this.curveType = source.curveType;
    this.tension = source.tension;
    return this;
  }
  toJSON() {
    const data2 = super.toJSON();
    data2.points = [];
    for (let i = 0, l = this.points.length; i < l; i++) {
      const point = this.points[i];
      data2.points.push(point.toArray());
    }
    data2.closed = this.closed;
    data2.curveType = this.curveType;
    data2.tension = this.tension;
    return data2;
  }
  fromJSON(json) {
    super.fromJSON(json);
    this.points = [];
    for (let i = 0, l = json.points.length; i < l; i++) {
      const point = json.points[i];
      this.points.push(new Vector3().fromArray(point));
    }
    this.closed = json.closed;
    this.curveType = json.curveType;
    this.tension = json.tension;
    return this;
  }
};
var CylinderGeometry = class _CylinderGeometry extends BufferGeometry {
  constructor(radiusTop = 1, radiusBottom = 1, height = 1, radialSegments = 32, heightSegments = 1, openEnded = false, thetaStart = 0, thetaLength = Math.PI * 2) {
    super();
    this.type = "CylinderGeometry";
    this.parameters = {
      radiusTop,
      radiusBottom,
      height,
      radialSegments,
      heightSegments,
      openEnded,
      thetaStart,
      thetaLength
    };
    const scope = this;
    radialSegments = Math.floor(radialSegments);
    heightSegments = Math.floor(heightSegments);
    const indices = [];
    const vertices = [];
    const normals = [];
    const uvs = [];
    let index = 0;
    const indexArray = [];
    const halfHeight = height / 2;
    let groupStart = 0;
    generateTorso();
    if (openEnded === false) {
      if (radiusTop > 0) generateCap(true);
      if (radiusBottom > 0) generateCap(false);
    }
    this.setIndex(indices);
    this.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    this.setAttribute("normal", new Float32BufferAttribute(normals, 3));
    this.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
    function generateTorso() {
      const normal = new Vector3();
      const vertex = new Vector3();
      let groupCount = 0;
      const slope = (radiusBottom - radiusTop) / height;
      for (let y = 0; y <= heightSegments; y++) {
        const indexRow = [];
        const v = y / heightSegments;
        const radius = v * (radiusBottom - radiusTop) + radiusTop;
        for (let x = 0; x <= radialSegments; x++) {
          const u = x / radialSegments;
          const theta = u * thetaLength + thetaStart;
          const sinTheta = Math.sin(theta);
          const cosTheta = Math.cos(theta);
          vertex.x = radius * sinTheta;
          vertex.y = -v * height + halfHeight;
          vertex.z = radius * cosTheta;
          vertices.push(vertex.x, vertex.y, vertex.z);
          normal.set(sinTheta, slope, cosTheta).normalize();
          normals.push(normal.x, normal.y, normal.z);
          uvs.push(u, 1 - v);
          indexRow.push(index++);
        }
        indexArray.push(indexRow);
      }
      for (let x = 0; x < radialSegments; x++) {
        for (let y = 0; y < heightSegments; y++) {
          const a = indexArray[y][x];
          const b = indexArray[y + 1][x];
          const c = indexArray[y + 1][x + 1];
          const d = indexArray[y][x + 1];
          if (radiusTop > 0 || y !== 0) {
            indices.push(a, b, d);
            groupCount += 3;
          }
          if (radiusBottom > 0 || y !== heightSegments - 1) {
            indices.push(b, c, d);
            groupCount += 3;
          }
        }
      }
      scope.addGroup(groupStart, groupCount, 0);
      groupStart += groupCount;
    }
    function generateCap(top) {
      const centerIndexStart = index;
      const uv = new Vector2();
      const vertex = new Vector3();
      let groupCount = 0;
      const radius = top === true ? radiusTop : radiusBottom;
      const sign = top === true ? 1 : -1;
      for (let x = 1; x <= radialSegments; x++) {
        vertices.push(0, halfHeight * sign, 0);
        normals.push(0, sign, 0);
        uvs.push(0.5, 0.5);
        index++;
      }
      const centerIndexEnd = index;
      for (let x = 0; x <= radialSegments; x++) {
        const u = x / radialSegments;
        const theta = u * thetaLength + thetaStart;
        const cosTheta = Math.cos(theta);
        const sinTheta = Math.sin(theta);
        vertex.x = radius * sinTheta;
        vertex.y = halfHeight * sign;
        vertex.z = radius * cosTheta;
        vertices.push(vertex.x, vertex.y, vertex.z);
        normals.push(0, sign, 0);
        uv.x = cosTheta * 0.5 + 0.5;
        uv.y = sinTheta * 0.5 * sign + 0.5;
        uvs.push(uv.x, uv.y);
        index++;
      }
      for (let x = 0; x < radialSegments; x++) {
        const c = centerIndexStart + x;
        const i = centerIndexEnd + x;
        if (top === true) {
          indices.push(i, i + 1, c);
        } else {
          indices.push(i + 1, i, c);
        }
        groupCount += 3;
      }
      scope.addGroup(groupStart, groupCount, top === true ? 1 : 2);
      groupStart += groupCount;
    }
  }
  copy(source) {
    super.copy(source);
    this.parameters = Object.assign({}, source.parameters);
    return this;
  }
  static fromJSON(data2) {
    return new _CylinderGeometry(data2.radiusTop, data2.radiusBottom, data2.height, data2.radialSegments, data2.heightSegments, data2.openEnded, data2.thetaStart, data2.thetaLength);
  }
};
var MeshStandardMaterial = class extends Material {
  static get type() {
    return "MeshStandardMaterial";
  }
  constructor(parameters) {
    super();
    this.isMeshStandardMaterial = true;
    this.defines = { "STANDARD": "" };
    this.color = new Color(16777215);
    this.roughness = 1;
    this.metalness = 0;
    this.map = null;
    this.lightMap = null;
    this.lightMapIntensity = 1;
    this.aoMap = null;
    this.aoMapIntensity = 1;
    this.emissive = new Color(0);
    this.emissiveIntensity = 1;
    this.emissiveMap = null;
    this.bumpMap = null;
    this.bumpScale = 1;
    this.normalMap = null;
    this.normalMapType = TangentSpaceNormalMap;
    this.normalScale = new Vector2(1, 1);
    this.displacementMap = null;
    this.displacementScale = 1;
    this.displacementBias = 0;
    this.roughnessMap = null;
    this.metalnessMap = null;
    this.alphaMap = null;
    this.envMap = null;
    this.envMapRotation = new Euler();
    this.envMapIntensity = 1;
    this.wireframe = false;
    this.wireframeLinewidth = 1;
    this.wireframeLinecap = "round";
    this.wireframeLinejoin = "round";
    this.flatShading = false;
    this.fog = true;
    this.setValues(parameters);
  }
  copy(source) {
    super.copy(source);
    this.defines = { "STANDARD": "" };
    this.color.copy(source.color);
    this.roughness = source.roughness;
    this.metalness = source.metalness;
    this.map = source.map;
    this.lightMap = source.lightMap;
    this.lightMapIntensity = source.lightMapIntensity;
    this.aoMap = source.aoMap;
    this.aoMapIntensity = source.aoMapIntensity;
    this.emissive.copy(source.emissive);
    this.emissiveMap = source.emissiveMap;
    this.emissiveIntensity = source.emissiveIntensity;
    this.bumpMap = source.bumpMap;
    this.bumpScale = source.bumpScale;
    this.normalMap = source.normalMap;
    this.normalMapType = source.normalMapType;
    this.normalScale.copy(source.normalScale);
    this.displacementMap = source.displacementMap;
    this.displacementScale = source.displacementScale;
    this.displacementBias = source.displacementBias;
    this.roughnessMap = source.roughnessMap;
    this.metalnessMap = source.metalnessMap;
    this.alphaMap = source.alphaMap;
    this.envMap = source.envMap;
    this.envMapRotation.copy(source.envMapRotation);
    this.envMapIntensity = source.envMapIntensity;
    this.wireframe = source.wireframe;
    this.wireframeLinewidth = source.wireframeLinewidth;
    this.wireframeLinecap = source.wireframeLinecap;
    this.wireframeLinejoin = source.wireframeLinejoin;
    this.flatShading = source.flatShading;
    this.fog = source.fog;
    return this;
  }
};
function convertArray(array, type, forceClone) {
  if (!array || // let 'undefined' and 'null' pass
  !forceClone && array.constructor === type) return array;
  if (typeof type.BYTES_PER_ELEMENT === "number") {
    return new type(array);
  }
  return Array.prototype.slice.call(array);
}
function isTypedArray(object) {
  return ArrayBuffer.isView(object) && !(object instanceof DataView);
}
var Interpolant = class {
  constructor(parameterPositions, sampleValues, sampleSize, resultBuffer) {
    this.parameterPositions = parameterPositions;
    this._cachedIndex = 0;
    this.resultBuffer = resultBuffer !== void 0 ? resultBuffer : new sampleValues.constructor(sampleSize);
    this.sampleValues = sampleValues;
    this.valueSize = sampleSize;
    this.settings = null;
    this.DefaultSettings_ = {};
  }
  evaluate(t) {
    const pp = this.parameterPositions;
    let i1 = this._cachedIndex, t1 = pp[i1], t0 = pp[i1 - 1];
    validate_interval: {
      seek: {
        let right;
        linear_scan: {
          forward_scan: if (!(t < t1)) {
            for (let giveUpAt = i1 + 2; ; ) {
              if (t1 === void 0) {
                if (t < t0) break forward_scan;
                i1 = pp.length;
                this._cachedIndex = i1;
                return this.copySampleValue_(i1 - 1);
              }
              if (i1 === giveUpAt) break;
              t0 = t1;
              t1 = pp[++i1];
              if (t < t1) {
                break seek;
              }
            }
            right = pp.length;
            break linear_scan;
          }
          if (!(t >= t0)) {
            const t1global = pp[1];
            if (t < t1global) {
              i1 = 2;
              t0 = t1global;
            }
            for (let giveUpAt = i1 - 2; ; ) {
              if (t0 === void 0) {
                this._cachedIndex = 0;
                return this.copySampleValue_(0);
              }
              if (i1 === giveUpAt) break;
              t1 = t0;
              t0 = pp[--i1 - 1];
              if (t >= t0) {
                break seek;
              }
            }
            right = i1;
            i1 = 0;
            break linear_scan;
          }
          break validate_interval;
        }
        while (i1 < right) {
          const mid = i1 + right >>> 1;
          if (t < pp[mid]) {
            right = mid;
          } else {
            i1 = mid + 1;
          }
        }
        t1 = pp[i1];
        t0 = pp[i1 - 1];
        if (t0 === void 0) {
          this._cachedIndex = 0;
          return this.copySampleValue_(0);
        }
        if (t1 === void 0) {
          i1 = pp.length;
          this._cachedIndex = i1;
          return this.copySampleValue_(i1 - 1);
        }
      }
      this._cachedIndex = i1;
      this.intervalChanged_(i1, t0, t1);
    }
    return this.interpolate_(i1, t0, t, t1);
  }
  getSettings_() {
    return this.settings || this.DefaultSettings_;
  }
  copySampleValue_(index) {
    const result = this.resultBuffer, values = this.sampleValues, stride = this.valueSize, offset = index * stride;
    for (let i = 0; i !== stride; ++i) {
      result[i] = values[offset + i];
    }
    return result;
  }
  // Template methods for derived classes:
  interpolate_() {
    throw new Error("call to abstract method");
  }
  intervalChanged_() {
  }
};
var CubicInterpolant = class extends Interpolant {
  constructor(parameterPositions, sampleValues, sampleSize, resultBuffer) {
    super(parameterPositions, sampleValues, sampleSize, resultBuffer);
    this._weightPrev = -0;
    this._offsetPrev = -0;
    this._weightNext = -0;
    this._offsetNext = -0;
    this.DefaultSettings_ = {
      endingStart: ZeroCurvatureEnding,
      endingEnd: ZeroCurvatureEnding
    };
  }
  intervalChanged_(i1, t0, t1) {
    const pp = this.parameterPositions;
    let iPrev = i1 - 2, iNext = i1 + 1, tPrev = pp[iPrev], tNext = pp[iNext];
    if (tPrev === void 0) {
      switch (this.getSettings_().endingStart) {
        case ZeroSlopeEnding:
          iPrev = i1;
          tPrev = 2 * t0 - t1;
          break;
        case WrapAroundEnding:
          iPrev = pp.length - 2;
          tPrev = t0 + pp[iPrev] - pp[iPrev + 1];
          break;
        default:
          iPrev = i1;
          tPrev = t1;
      }
    }
    if (tNext === void 0) {
      switch (this.getSettings_().endingEnd) {
        case ZeroSlopeEnding:
          iNext = i1;
          tNext = 2 * t1 - t0;
          break;
        case WrapAroundEnding:
          iNext = 1;
          tNext = t1 + pp[1] - pp[0];
          break;
        default:
          iNext = i1 - 1;
          tNext = t0;
      }
    }
    const halfDt = (t1 - t0) * 0.5, stride = this.valueSize;
    this._weightPrev = halfDt / (t0 - tPrev);
    this._weightNext = halfDt / (tNext - t1);
    this._offsetPrev = iPrev * stride;
    this._offsetNext = iNext * stride;
  }
  interpolate_(i1, t0, t, t1) {
    const result = this.resultBuffer, values = this.sampleValues, stride = this.valueSize, o1 = i1 * stride, o0 = o1 - stride, oP = this._offsetPrev, oN = this._offsetNext, wP = this._weightPrev, wN = this._weightNext, p = (t - t0) / (t1 - t0), pp = p * p, ppp = pp * p;
    const sP = -wP * ppp + 2 * wP * pp - wP * p;
    const s0 = (1 + wP) * ppp + (-1.5 - 2 * wP) * pp + (-0.5 + wP) * p + 1;
    const s1 = (-1 - wN) * ppp + (1.5 + wN) * pp + 0.5 * p;
    const sN = wN * ppp - wN * pp;
    for (let i = 0; i !== stride; ++i) {
      result[i] = sP * values[oP + i] + s0 * values[o0 + i] + s1 * values[o1 + i] + sN * values[oN + i];
    }
    return result;
  }
};
var LinearInterpolant = class extends Interpolant {
  constructor(parameterPositions, sampleValues, sampleSize, resultBuffer) {
    super(parameterPositions, sampleValues, sampleSize, resultBuffer);
  }
  interpolate_(i1, t0, t, t1) {
    const result = this.resultBuffer, values = this.sampleValues, stride = this.valueSize, offset1 = i1 * stride, offset0 = offset1 - stride, weight1 = (t - t0) / (t1 - t0), weight0 = 1 - weight1;
    for (let i = 0; i !== stride; ++i) {
      result[i] = values[offset0 + i] * weight0 + values[offset1 + i] * weight1;
    }
    return result;
  }
};
var DiscreteInterpolant = class extends Interpolant {
  constructor(parameterPositions, sampleValues, sampleSize, resultBuffer) {
    super(parameterPositions, sampleValues, sampleSize, resultBuffer);
  }
  interpolate_(i1) {
    return this.copySampleValue_(i1 - 1);
  }
};
var KeyframeTrack = class {
  constructor(name, times, values, interpolation) {
    if (name === void 0) throw new Error("THREE.KeyframeTrack: track name is undefined");
    if (times === void 0 || times.length === 0) throw new Error("THREE.KeyframeTrack: no keyframes in track named " + name);
    this.name = name;
    this.times = convertArray(times, this.TimeBufferType);
    this.values = convertArray(values, this.ValueBufferType);
    this.setInterpolation(interpolation || this.DefaultInterpolation);
  }
  // Serialization (in static context, because of constructor invocation
  // and automatic invocation of .toJSON):
  static toJSON(track) {
    const trackType = track.constructor;
    let json;
    if (trackType.toJSON !== this.toJSON) {
      json = trackType.toJSON(track);
    } else {
      json = {
        "name": track.name,
        "times": convertArray(track.times, Array),
        "values": convertArray(track.values, Array)
      };
      const interpolation = track.getInterpolation();
      if (interpolation !== track.DefaultInterpolation) {
        json.interpolation = interpolation;
      }
    }
    json.type = track.ValueTypeName;
    return json;
  }
  InterpolantFactoryMethodDiscrete(result) {
    return new DiscreteInterpolant(this.times, this.values, this.getValueSize(), result);
  }
  InterpolantFactoryMethodLinear(result) {
    return new LinearInterpolant(this.times, this.values, this.getValueSize(), result);
  }
  InterpolantFactoryMethodSmooth(result) {
    return new CubicInterpolant(this.times, this.values, this.getValueSize(), result);
  }
  setInterpolation(interpolation) {
    let factoryMethod;
    switch (interpolation) {
      case InterpolateDiscrete:
        factoryMethod = this.InterpolantFactoryMethodDiscrete;
        break;
      case InterpolateLinear:
        factoryMethod = this.InterpolantFactoryMethodLinear;
        break;
      case InterpolateSmooth:
        factoryMethod = this.InterpolantFactoryMethodSmooth;
        break;
    }
    if (factoryMethod === void 0) {
      const message = "unsupported interpolation for " + this.ValueTypeName + " keyframe track named " + this.name;
      if (this.createInterpolant === void 0) {
        if (interpolation !== this.DefaultInterpolation) {
          this.setInterpolation(this.DefaultInterpolation);
        } else {
          throw new Error(message);
        }
      }
      console.warn("THREE.KeyframeTrack:", message);
      return this;
    }
    this.createInterpolant = factoryMethod;
    return this;
  }
  getInterpolation() {
    switch (this.createInterpolant) {
      case this.InterpolantFactoryMethodDiscrete:
        return InterpolateDiscrete;
      case this.InterpolantFactoryMethodLinear:
        return InterpolateLinear;
      case this.InterpolantFactoryMethodSmooth:
        return InterpolateSmooth;
    }
  }
  getValueSize() {
    return this.values.length / this.times.length;
  }
  // move all keyframes either forwards or backwards in time
  shift(timeOffset) {
    if (timeOffset !== 0) {
      const times = this.times;
      for (let i = 0, n = times.length; i !== n; ++i) {
        times[i] += timeOffset;
      }
    }
    return this;
  }
  // scale all keyframe times by a factor (useful for frame <-> seconds conversions)
  scale(timeScale) {
    if (timeScale !== 1) {
      const times = this.times;
      for (let i = 0, n = times.length; i !== n; ++i) {
        times[i] *= timeScale;
      }
    }
    return this;
  }
  // removes keyframes before and after animation without changing any values within the range [startTime, endTime].
  // IMPORTANT: We do not shift around keys to the start of the track time, because for interpolated keys this will change their values
  trim(startTime, endTime) {
    const times = this.times, nKeys = times.length;
    let from = 0, to = nKeys - 1;
    while (from !== nKeys && times[from] < startTime) {
      ++from;
    }
    while (to !== -1 && times[to] > endTime) {
      --to;
    }
    ++to;
    if (from !== 0 || to !== nKeys) {
      if (from >= to) {
        to = Math.max(to, 1);
        from = to - 1;
      }
      const stride = this.getValueSize();
      this.times = times.slice(from, to);
      this.values = this.values.slice(from * stride, to * stride);
    }
    return this;
  }
  // ensure we do not get a GarbageInGarbageOut situation, make sure tracks are at least minimally viable
  validate() {
    let valid = true;
    const valueSize = this.getValueSize();
    if (valueSize - Math.floor(valueSize) !== 0) {
      console.error("THREE.KeyframeTrack: Invalid value size in track.", this);
      valid = false;
    }
    const times = this.times, values = this.values, nKeys = times.length;
    if (nKeys === 0) {
      console.error("THREE.KeyframeTrack: Track is empty.", this);
      valid = false;
    }
    let prevTime = null;
    for (let i = 0; i !== nKeys; i++) {
      const currTime = times[i];
      if (typeof currTime === "number" && isNaN(currTime)) {
        console.error("THREE.KeyframeTrack: Time is not a valid number.", this, i, currTime);
        valid = false;
        break;
      }
      if (prevTime !== null && prevTime > currTime) {
        console.error("THREE.KeyframeTrack: Out of order keys.", this, i, currTime, prevTime);
        valid = false;
        break;
      }
      prevTime = currTime;
    }
    if (values !== void 0) {
      if (isTypedArray(values)) {
        for (let i = 0, n = values.length; i !== n; ++i) {
          const value = values[i];
          if (isNaN(value)) {
            console.error("THREE.KeyframeTrack: Value is not a valid number.", this, i, value);
            valid = false;
            break;
          }
        }
      }
    }
    return valid;
  }
  // removes equivalent sequential keys as common in morph target sequences
  // (0,0,0,0,1,1,1,0,0,0,0,0,0,0) --> (0,0,1,1,0,0)
  optimize() {
    const times = this.times.slice(), values = this.values.slice(), stride = this.getValueSize(), smoothInterpolation = this.getInterpolation() === InterpolateSmooth, lastIndex = times.length - 1;
    let writeIndex = 1;
    for (let i = 1; i < lastIndex; ++i) {
      let keep = false;
      const time = times[i];
      const timeNext = times[i + 1];
      if (time !== timeNext && (i !== 1 || time !== times[0])) {
        if (!smoothInterpolation) {
          const offset = i * stride, offsetP = offset - stride, offsetN = offset + stride;
          for (let j = 0; j !== stride; ++j) {
            const value = values[offset + j];
            if (value !== values[offsetP + j] || value !== values[offsetN + j]) {
              keep = true;
              break;
            }
          }
        } else {
          keep = true;
        }
      }
      if (keep) {
        if (i !== writeIndex) {
          times[writeIndex] = times[i];
          const readOffset = i * stride, writeOffset = writeIndex * stride;
          for (let j = 0; j !== stride; ++j) {
            values[writeOffset + j] = values[readOffset + j];
          }
        }
        ++writeIndex;
      }
    }
    if (lastIndex > 0) {
      times[writeIndex] = times[lastIndex];
      for (let readOffset = lastIndex * stride, writeOffset = writeIndex * stride, j = 0; j !== stride; ++j) {
        values[writeOffset + j] = values[readOffset + j];
      }
      ++writeIndex;
    }
    if (writeIndex !== times.length) {
      this.times = times.slice(0, writeIndex);
      this.values = values.slice(0, writeIndex * stride);
    } else {
      this.times = times;
      this.values = values;
    }
    return this;
  }
  clone() {
    const times = this.times.slice();
    const values = this.values.slice();
    const TypedKeyframeTrack = this.constructor;
    const track = new TypedKeyframeTrack(this.name, times, values);
    track.createInterpolant = this.createInterpolant;
    return track;
  }
};
KeyframeTrack.prototype.TimeBufferType = Float32Array;
KeyframeTrack.prototype.ValueBufferType = Float32Array;
KeyframeTrack.prototype.DefaultInterpolation = InterpolateLinear;
var BooleanKeyframeTrack = class extends KeyframeTrack {
  // No interpolation parameter because only InterpolateDiscrete is valid.
  constructor(name, times, values) {
    super(name, times, values);
  }
};
BooleanKeyframeTrack.prototype.ValueTypeName = "bool";
BooleanKeyframeTrack.prototype.ValueBufferType = Array;
BooleanKeyframeTrack.prototype.DefaultInterpolation = InterpolateDiscrete;
BooleanKeyframeTrack.prototype.InterpolantFactoryMethodLinear = void 0;
BooleanKeyframeTrack.prototype.InterpolantFactoryMethodSmooth = void 0;
var ColorKeyframeTrack = class extends KeyframeTrack {
};
ColorKeyframeTrack.prototype.ValueTypeName = "color";
var NumberKeyframeTrack = class extends KeyframeTrack {
};
NumberKeyframeTrack.prototype.ValueTypeName = "number";
var QuaternionLinearInterpolant = class extends Interpolant {
  constructor(parameterPositions, sampleValues, sampleSize, resultBuffer) {
    super(parameterPositions, sampleValues, sampleSize, resultBuffer);
  }
  interpolate_(i1, t0, t, t1) {
    const result = this.resultBuffer, values = this.sampleValues, stride = this.valueSize, alpha = (t - t0) / (t1 - t0);
    let offset = i1 * stride;
    for (let end = offset + stride; offset !== end; offset += 4) {
      Quaternion.slerpFlat(result, 0, values, offset - stride, values, offset, alpha);
    }
    return result;
  }
};
var QuaternionKeyframeTrack = class extends KeyframeTrack {
  InterpolantFactoryMethodLinear(result) {
    return new QuaternionLinearInterpolant(this.times, this.values, this.getValueSize(), result);
  }
};
QuaternionKeyframeTrack.prototype.ValueTypeName = "quaternion";
QuaternionKeyframeTrack.prototype.InterpolantFactoryMethodSmooth = void 0;
var StringKeyframeTrack = class extends KeyframeTrack {
  // No interpolation parameter because only InterpolateDiscrete is valid.
  constructor(name, times, values) {
    super(name, times, values);
  }
};
StringKeyframeTrack.prototype.ValueTypeName = "string";
StringKeyframeTrack.prototype.ValueBufferType = Array;
StringKeyframeTrack.prototype.DefaultInterpolation = InterpolateDiscrete;
StringKeyframeTrack.prototype.InterpolantFactoryMethodLinear = void 0;
StringKeyframeTrack.prototype.InterpolantFactoryMethodSmooth = void 0;
var VectorKeyframeTrack = class extends KeyframeTrack {
};
VectorKeyframeTrack.prototype.ValueTypeName = "vector";
var LoadingManager = class {
  constructor(onLoad, onProgress, onError) {
    const scope = this;
    let isLoading = false;
    let itemsLoaded = 0;
    let itemsTotal = 0;
    let urlModifier = void 0;
    const handlers = [];
    this.onStart = void 0;
    this.onLoad = onLoad;
    this.onProgress = onProgress;
    this.onError = onError;
    this.itemStart = function(url) {
      itemsTotal++;
      if (isLoading === false) {
        if (scope.onStart !== void 0) {
          scope.onStart(url, itemsLoaded, itemsTotal);
        }
      }
      isLoading = true;
    };
    this.itemEnd = function(url) {
      itemsLoaded++;
      if (scope.onProgress !== void 0) {
        scope.onProgress(url, itemsLoaded, itemsTotal);
      }
      if (itemsLoaded === itemsTotal) {
        isLoading = false;
        if (scope.onLoad !== void 0) {
          scope.onLoad();
        }
      }
    };
    this.itemError = function(url) {
      if (scope.onError !== void 0) {
        scope.onError(url);
      }
    };
    this.resolveURL = function(url) {
      if (urlModifier) {
        return urlModifier(url);
      }
      return url;
    };
    this.setURLModifier = function(transform) {
      urlModifier = transform;
      return this;
    };
    this.addHandler = function(regex, loader) {
      handlers.push(regex, loader);
      return this;
    };
    this.removeHandler = function(regex) {
      const index = handlers.indexOf(regex);
      if (index !== -1) {
        handlers.splice(index, 2);
      }
      return this;
    };
    this.getHandler = function(file) {
      for (let i = 0, l = handlers.length; i < l; i += 2) {
        const regex = handlers[i];
        const loader = handlers[i + 1];
        if (regex.global) regex.lastIndex = 0;
        if (regex.test(file)) {
          return loader;
        }
      }
      return null;
    };
  }
};
var DefaultLoadingManager = /* @__PURE__ */ new LoadingManager();
var Loader = class {
  constructor(manager) {
    this.manager = manager !== void 0 ? manager : DefaultLoadingManager;
    this.crossOrigin = "anonymous";
    this.withCredentials = false;
    this.path = "";
    this.resourcePath = "";
    this.requestHeader = {};
  }
  load() {
  }
  loadAsync(url, onProgress) {
    const scope = this;
    return new Promise(function(resolve, reject) {
      scope.load(url, resolve, onProgress, reject);
    });
  }
  parse() {
  }
  setCrossOrigin(crossOrigin) {
    this.crossOrigin = crossOrigin;
    return this;
  }
  setWithCredentials(value) {
    this.withCredentials = value;
    return this;
  }
  setPath(path) {
    this.path = path;
    return this;
  }
  setResourcePath(resourcePath) {
    this.resourcePath = resourcePath;
    return this;
  }
  setRequestHeader(requestHeader) {
    this.requestHeader = requestHeader;
    return this;
  }
};
Loader.DEFAULT_MATERIAL_NAME = "__DEFAULT";
var _RESERVED_CHARS_RE = "\\[\\]\\.:\\/";
var _reservedRe = new RegExp("[" + _RESERVED_CHARS_RE + "]", "g");
var _wordChar = "[^" + _RESERVED_CHARS_RE + "]";
var _wordCharOrDot = "[^" + _RESERVED_CHARS_RE.replace("\\.", "") + "]";
var _directoryRe = /* @__PURE__ */ /((?:WC+[\/:])*)/.source.replace("WC", _wordChar);
var _nodeRe = /* @__PURE__ */ /(WCOD+)?/.source.replace("WCOD", _wordCharOrDot);
var _objectRe = /* @__PURE__ */ /(?:\.(WC+)(?:\[(.+)\])?)?/.source.replace("WC", _wordChar);
var _propertyRe = /* @__PURE__ */ /\.(WC+)(?:\[(.+)\])?/.source.replace("WC", _wordChar);
var _trackRe = new RegExp(
  "^" + _directoryRe + _nodeRe + _objectRe + _propertyRe + "$"
);
var _supportedObjectNames = ["material", "materials", "bones", "map"];
var Composite = class {
  constructor(targetGroup, path, optionalParsedPath) {
    const parsedPath = optionalParsedPath || PropertyBinding.parseTrackName(path);
    this._targetGroup = targetGroup;
    this._bindings = targetGroup.subscribe_(path, parsedPath);
  }
  getValue(array, offset) {
    this.bind();
    const firstValidIndex = this._targetGroup.nCachedObjects_, binding = this._bindings[firstValidIndex];
    if (binding !== void 0) binding.getValue(array, offset);
  }
  setValue(array, offset) {
    const bindings = this._bindings;
    for (let i = this._targetGroup.nCachedObjects_, n = bindings.length; i !== n; ++i) {
      bindings[i].setValue(array, offset);
    }
  }
  bind() {
    const bindings = this._bindings;
    for (let i = this._targetGroup.nCachedObjects_, n = bindings.length; i !== n; ++i) {
      bindings[i].bind();
    }
  }
  unbind() {
    const bindings = this._bindings;
    for (let i = this._targetGroup.nCachedObjects_, n = bindings.length; i !== n; ++i) {
      bindings[i].unbind();
    }
  }
};
var PropertyBinding = class _PropertyBinding {
  constructor(rootNode, path, parsedPath) {
    this.path = path;
    this.parsedPath = parsedPath || _PropertyBinding.parseTrackName(path);
    this.node = _PropertyBinding.findNode(rootNode, this.parsedPath.nodeName);
    this.rootNode = rootNode;
    this.getValue = this._getValue_unbound;
    this.setValue = this._setValue_unbound;
  }
  static create(root, path, parsedPath) {
    if (!(root && root.isAnimationObjectGroup)) {
      return new _PropertyBinding(root, path, parsedPath);
    } else {
      return new _PropertyBinding.Composite(root, path, parsedPath);
    }
  }
  /**
   * Replaces spaces with underscores and removes unsupported characters from
   * node names, to ensure compatibility with parseTrackName().
   *
   * @param {string} name Node name to be sanitized.
   * @return {string}
   */
  static sanitizeNodeName(name) {
    return name.replace(/\s/g, "_").replace(_reservedRe, "");
  }
  static parseTrackName(trackName) {
    const matches = _trackRe.exec(trackName);
    if (matches === null) {
      throw new Error("PropertyBinding: Cannot parse trackName: " + trackName);
    }
    const results = {
      // directoryName: matches[ 1 ], // (tschw) currently unused
      nodeName: matches[2],
      objectName: matches[3],
      objectIndex: matches[4],
      propertyName: matches[5],
      // required
      propertyIndex: matches[6]
    };
    const lastDot = results.nodeName && results.nodeName.lastIndexOf(".");
    if (lastDot !== void 0 && lastDot !== -1) {
      const objectName = results.nodeName.substring(lastDot + 1);
      if (_supportedObjectNames.indexOf(objectName) !== -1) {
        results.nodeName = results.nodeName.substring(0, lastDot);
        results.objectName = objectName;
      }
    }
    if (results.propertyName === null || results.propertyName.length === 0) {
      throw new Error("PropertyBinding: can not parse propertyName from trackName: " + trackName);
    }
    return results;
  }
  static findNode(root, nodeName) {
    if (nodeName === void 0 || nodeName === "" || nodeName === "." || nodeName === -1 || nodeName === root.name || nodeName === root.uuid) {
      return root;
    }
    if (root.skeleton) {
      const bone = root.skeleton.getBoneByName(nodeName);
      if (bone !== void 0) {
        return bone;
      }
    }
    if (root.children) {
      const searchNodeSubtree = function(children) {
        for (let i = 0; i < children.length; i++) {
          const childNode = children[i];
          if (childNode.name === nodeName || childNode.uuid === nodeName) {
            return childNode;
          }
          const result = searchNodeSubtree(childNode.children);
          if (result) return result;
        }
        return null;
      };
      const subTreeNode = searchNodeSubtree(root.children);
      if (subTreeNode) {
        return subTreeNode;
      }
    }
    return null;
  }
  // these are used to "bind" a nonexistent property
  _getValue_unavailable() {
  }
  _setValue_unavailable() {
  }
  // Getters
  _getValue_direct(buffer, offset) {
    buffer[offset] = this.targetObject[this.propertyName];
  }
  _getValue_array(buffer, offset) {
    const source = this.resolvedProperty;
    for (let i = 0, n = source.length; i !== n; ++i) {
      buffer[offset++] = source[i];
    }
  }
  _getValue_arrayElement(buffer, offset) {
    buffer[offset] = this.resolvedProperty[this.propertyIndex];
  }
  _getValue_toArray(buffer, offset) {
    this.resolvedProperty.toArray(buffer, offset);
  }
  // Direct
  _setValue_direct(buffer, offset) {
    this.targetObject[this.propertyName] = buffer[offset];
  }
  _setValue_direct_setNeedsUpdate(buffer, offset) {
    this.targetObject[this.propertyName] = buffer[offset];
    this.targetObject.needsUpdate = true;
  }
  _setValue_direct_setMatrixWorldNeedsUpdate(buffer, offset) {
    this.targetObject[this.propertyName] = buffer[offset];
    this.targetObject.matrixWorldNeedsUpdate = true;
  }
  // EntireArray
  _setValue_array(buffer, offset) {
    const dest = this.resolvedProperty;
    for (let i = 0, n = dest.length; i !== n; ++i) {
      dest[i] = buffer[offset++];
    }
  }
  _setValue_array_setNeedsUpdate(buffer, offset) {
    const dest = this.resolvedProperty;
    for (let i = 0, n = dest.length; i !== n; ++i) {
      dest[i] = buffer[offset++];
    }
    this.targetObject.needsUpdate = true;
  }
  _setValue_array_setMatrixWorldNeedsUpdate(buffer, offset) {
    const dest = this.resolvedProperty;
    for (let i = 0, n = dest.length; i !== n; ++i) {
      dest[i] = buffer[offset++];
    }
    this.targetObject.matrixWorldNeedsUpdate = true;
  }
  // ArrayElement
  _setValue_arrayElement(buffer, offset) {
    this.resolvedProperty[this.propertyIndex] = buffer[offset];
  }
  _setValue_arrayElement_setNeedsUpdate(buffer, offset) {
    this.resolvedProperty[this.propertyIndex] = buffer[offset];
    this.targetObject.needsUpdate = true;
  }
  _setValue_arrayElement_setMatrixWorldNeedsUpdate(buffer, offset) {
    this.resolvedProperty[this.propertyIndex] = buffer[offset];
    this.targetObject.matrixWorldNeedsUpdate = true;
  }
  // HasToFromArray
  _setValue_fromArray(buffer, offset) {
    this.resolvedProperty.fromArray(buffer, offset);
  }
  _setValue_fromArray_setNeedsUpdate(buffer, offset) {
    this.resolvedProperty.fromArray(buffer, offset);
    this.targetObject.needsUpdate = true;
  }
  _setValue_fromArray_setMatrixWorldNeedsUpdate(buffer, offset) {
    this.resolvedProperty.fromArray(buffer, offset);
    this.targetObject.matrixWorldNeedsUpdate = true;
  }
  _getValue_unbound(targetArray, offset) {
    this.bind();
    this.getValue(targetArray, offset);
  }
  _setValue_unbound(sourceArray, offset) {
    this.bind();
    this.setValue(sourceArray, offset);
  }
  // create getter / setter pair for a property in the scene graph
  bind() {
    let targetObject = this.node;
    const parsedPath = this.parsedPath;
    const objectName = parsedPath.objectName;
    const propertyName = parsedPath.propertyName;
    let propertyIndex = parsedPath.propertyIndex;
    if (!targetObject) {
      targetObject = _PropertyBinding.findNode(this.rootNode, parsedPath.nodeName);
      this.node = targetObject;
    }
    this.getValue = this._getValue_unavailable;
    this.setValue = this._setValue_unavailable;
    if (!targetObject) {
      console.warn("THREE.PropertyBinding: No target node found for track: " + this.path + ".");
      return;
    }
    if (objectName) {
      let objectIndex = parsedPath.objectIndex;
      switch (objectName) {
        case "materials":
          if (!targetObject.material) {
            console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.", this);
            return;
          }
          if (!targetObject.material.materials) {
            console.error("THREE.PropertyBinding: Can not bind to material.materials as node.material does not have a materials array.", this);
            return;
          }
          targetObject = targetObject.material.materials;
          break;
        case "bones":
          if (!targetObject.skeleton) {
            console.error("THREE.PropertyBinding: Can not bind to bones as node does not have a skeleton.", this);
            return;
          }
          targetObject = targetObject.skeleton.bones;
          for (let i = 0; i < targetObject.length; i++) {
            if (targetObject[i].name === objectIndex) {
              objectIndex = i;
              break;
            }
          }
          break;
        case "map":
          if ("map" in targetObject) {
            targetObject = targetObject.map;
            break;
          }
          if (!targetObject.material) {
            console.error("THREE.PropertyBinding: Can not bind to material as node does not have a material.", this);
            return;
          }
          if (!targetObject.material.map) {
            console.error("THREE.PropertyBinding: Can not bind to material.map as node.material does not have a map.", this);
            return;
          }
          targetObject = targetObject.material.map;
          break;
        default:
          if (targetObject[objectName] === void 0) {
            console.error("THREE.PropertyBinding: Can not bind to objectName of node undefined.", this);
            return;
          }
          targetObject = targetObject[objectName];
      }
      if (objectIndex !== void 0) {
        if (targetObject[objectIndex] === void 0) {
          console.error("THREE.PropertyBinding: Trying to bind to objectIndex of objectName, but is undefined.", this, targetObject);
          return;
        }
        targetObject = targetObject[objectIndex];
      }
    }
    const nodeProperty = targetObject[propertyName];
    if (nodeProperty === void 0) {
      const nodeName = parsedPath.nodeName;
      console.error("THREE.PropertyBinding: Trying to update property for track: " + nodeName + "." + propertyName + " but it wasn't found.", targetObject);
      return;
    }
    let versioning = this.Versioning.None;
    this.targetObject = targetObject;
    if (targetObject.needsUpdate !== void 0) {
      versioning = this.Versioning.NeedsUpdate;
    } else if (targetObject.matrixWorldNeedsUpdate !== void 0) {
      versioning = this.Versioning.MatrixWorldNeedsUpdate;
    }
    let bindingType = this.BindingType.Direct;
    if (propertyIndex !== void 0) {
      if (propertyName === "morphTargetInfluences") {
        if (!targetObject.geometry) {
          console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.", this);
          return;
        }
        if (!targetObject.geometry.morphAttributes) {
          console.error("THREE.PropertyBinding: Can not bind to morphTargetInfluences because node does not have a geometry.morphAttributes.", this);
          return;
        }
        if (targetObject.morphTargetDictionary[propertyIndex] !== void 0) {
          propertyIndex = targetObject.morphTargetDictionary[propertyIndex];
        }
      }
      bindingType = this.BindingType.ArrayElement;
      this.resolvedProperty = nodeProperty;
      this.propertyIndex = propertyIndex;
    } else if (nodeProperty.fromArray !== void 0 && nodeProperty.toArray !== void 0) {
      bindingType = this.BindingType.HasFromToArray;
      this.resolvedProperty = nodeProperty;
    } else if (Array.isArray(nodeProperty)) {
      bindingType = this.BindingType.EntireArray;
      this.resolvedProperty = nodeProperty;
    } else {
      this.propertyName = propertyName;
    }
    this.getValue = this.GetterByBindingType[bindingType];
    this.setValue = this.SetterByBindingTypeAndVersioning[bindingType][versioning];
  }
  unbind() {
    this.node = null;
    this.getValue = this._getValue_unbound;
    this.setValue = this._setValue_unbound;
  }
};
PropertyBinding.Composite = Composite;
PropertyBinding.prototype.BindingType = {
  Direct: 0,
  EntireArray: 1,
  ArrayElement: 2,
  HasFromToArray: 3
};
PropertyBinding.prototype.Versioning = {
  None: 0,
  NeedsUpdate: 1,
  MatrixWorldNeedsUpdate: 2
};
PropertyBinding.prototype.GetterByBindingType = [
  PropertyBinding.prototype._getValue_direct,
  PropertyBinding.prototype._getValue_array,
  PropertyBinding.prototype._getValue_arrayElement,
  PropertyBinding.prototype._getValue_toArray
];
PropertyBinding.prototype.SetterByBindingTypeAndVersioning = [
  [
    // Direct
    PropertyBinding.prototype._setValue_direct,
    PropertyBinding.prototype._setValue_direct_setNeedsUpdate,
    PropertyBinding.prototype._setValue_direct_setMatrixWorldNeedsUpdate
  ],
  [
    // EntireArray
    PropertyBinding.prototype._setValue_array,
    PropertyBinding.prototype._setValue_array_setNeedsUpdate,
    PropertyBinding.prototype._setValue_array_setMatrixWorldNeedsUpdate
  ],
  [
    // ArrayElement
    PropertyBinding.prototype._setValue_arrayElement,
    PropertyBinding.prototype._setValue_arrayElement_setNeedsUpdate,
    PropertyBinding.prototype._setValue_arrayElement_setMatrixWorldNeedsUpdate
  ],
  [
    // HasToFromArray
    PropertyBinding.prototype._setValue_fromArray,
    PropertyBinding.prototype._setValue_fromArray_setNeedsUpdate,
    PropertyBinding.prototype._setValue_fromArray_setMatrixWorldNeedsUpdate
  ]
];
var _controlInterpolantsResultBuffer = new Float32Array(1);
if (typeof __THREE_DEVTOOLS__ !== "undefined") {
  __THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("register", { detail: {
    revision: REVISION
  } }));
}
if (typeof window !== "undefined") {
  if (window.__THREE__) {
    console.warn("WARNING: Multiple instances of Three.js being imported.");
  } else {
    window.__THREE__ = REVISION;
  }
}

// circuit-normals.js
function buildCircuitNormals(geometry) {
  geometry.computeVertexNormals();
  const source = geometry.attributes.normal.array, packed = new Int16Array(source.length);
  for (let i = 0; i < packed.length; i++) packed[i] = Math.round(source[i] * 32767);
  geometry.setAttribute("normal", new BufferAttribute(packed, 3, true));
}

// monza-straight.js
var ice = 15001570;
var alloy = 11582396;
var slate = 3490377;
var ink = 1516586;
var white = 16777215;
var verde = 554577;
var rosso = 13183529;
var paint = [verde, ice, rosso];
var size = 1024;
var regions = {
  plain: [979, 473, 24, 24],
  concrete: [5, 6, 1014, 116],
  ribs: [5, 134, 1014, 84],
  speed: [5, 230, 502, 74],
  circuit: [517, 230, 502, 74],
  central: [5, 316, 502, 74],
  pits: [517, 316, 502, 74],
  grille: [5, 402, 205, 102],
  panels: [221, 402, 214, 102],
  lane: [447, 402, 490, 102],
  exit: [953, 402, 64, 48]
};
var corners = Object.fromEntries(Object.entries(regions).map(([key, [x, y, w, h]]) => {
  const u = Math.round(x * 65535 / size), v = Math.round((1 - (y + h) / 512) * 65535);
  const right = Math.round((x + w) * 65535 / size), top = Math.round((1 - y / 512) * 65535);
  if (key === "plain") {
    const center = Math.round((u + right) / 2), middle = Math.round((v + top) / 2);
    return [key, [center, middle, center, middle, center, middle, center, middle]];
  }
  return [key, [u, v, right, v, right, top, u, top]];
}));
for (const key of ["concrete", "lane"]) {
  const [u, v, right, , , top] = corners[key];
  corners[key + "Reverse"] = [right, v, u, v, u, top, right, top];
}
function makeAtlas(detail) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas"), scale = detail ? 1 : 0.5;
  canvas.width = size * scale;
  canvas.height = size * scale / 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  if (scale !== 1) ctx.scale(scale, scale);
  const rect = (x, y, w, h, c) => {
    ctx.fillStyle = c;
    ctx.fillRect(x, y, w, h);
  };
  let seed = 1947;
  const rand = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const fade = (y, height, steps) => {
    const gradient = ctx.createLinearGradient(0, y, 0, y + height);
    for (const [t, c] of steps) gradient.addColorStop(t, c);
    return gradient;
  };
  rect(0, 0, 1024, 512, "#ffffff");
  rect(0, 0, 1024, 128, fade(4, 119, [[0, "#a2a8ac"], [0.12, "#edeae2"], [0.68, "#d8d8d2"], [1, "#898e8c"]]));
  const streak = fade(6, 73, [[0, "#46443c31"], [1, "#77756a00"]]);
  const mud = fade(68, 54, [[0, "#37342800"], [1, "#463b2937"]]);
  for (let i = 0; i < 86; i++) {
    const x = rand() * 1024, width = rand() * 9 + 0.6;
    rect(x, 6, width, 73, streak);
    rect(x, 68, width * 0.7, 54, mud);
  }
  for (let i = 0; i < (detail ? 6400 : 1200); i++) {
    rect(1024 * rand(), 5 + 115 * rand(), 0.8 + rand() * 2, 0.7 + rand() * 1.5, rand() > 0.4 ? "#11191325" : "#fffffa50");
  }
  for (let x = 53; x < 1024; x += 229) for (const y of [33, 94]) {
    rect(x - 2, y - 2, 5, 6, "#f2f1e9");
    rect(x - 2, y - 2, 5, 5, "#868c89");
    rect(x - 1, y - 1, 3, 3, "#515958");
  }
  rect(0, 128, 1024, 96, "#b7c0c3");
  for (let y = 133; y < 220; y += 12) {
    rect(0, y, 1024, 12, fade(y, 12, [[0, "#818c93"], [0.19, "#e9eae3"], [0.68, "#c2cbca"], [1, "#869194"]]));
  }
  for (let x = 5; x < 1024; x += 126.75) {
    rect(x - 1, 132, 2, 88, "#48515566");
    rect(x + 1, 132, 1, 88, "#ffffffe0");
    for (const y of [143, 203]) rect(x + 6, y, 2.6, 2.6, "#546168");
  }
  function sign(key, label, number, body, letter, wide = false) {
    const [x, y, w, h] = regions[key];
    rect(x - 5, y - 5, w + 10, h + 10, body);
    for (let i = 0; i < 3; i++) rect(x + 9 + i * 10, y + 6, 10, h - 12, ["#138356", "#f7f3eb", "#d5322e"][i]);
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    ctx.fillStyle = letter;
    ctx.font = "italic 900 49px Arial, sans-serif";
    ctx.fillText(label, x + 54, y + 39, wide ? 425 : 331);
    if (number) {
      rect(x + 390, y + 11, 1, 52, letter);
      ctx.font = "bold 41px Arial, sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = letter;
      ctx.fillText(number, x + 443, y + 39, 84);
    }
    rect(x, y + 2, w, 1, "#ffffff48");
    rect(x, y + h - 3, w, 2, "#14161940");
    for (const px2 of [x + 3, x + w - 5]) for (const py2 of [y + 6, y + h - 8]) rect(px2, py2, 2, 2, "#747d78");
  }
  sign("speed", "MONZA", "1922", "#164137", "#f7f6ed");
  sign("circuit", "AUTODROMO NAZIONALE", "", "#eeeee9", "#143b34", true);
  sign("central", "CENTRALE", "01", "#193442", "#f9f9ed");
  sign("pits", "RETTIFILO BOX", "", "#edf0ed", "#1a333b", true);
  rect(0, 396, 216, 116, "#202a2c");
  for (let y = 401; y < 510; y += 8) {
    rect(0, y, 216, 3, "#657279");
    rect(0, y, 216, 1, "#9aadae");
  }
  for (let x = 4; x < 216; x += 51) {
    rect(x, 398, 3, 111, "#515d60");
    rect(x + 1, 398, 1, 111, "#98a2a3");
  }
  rect(216, 396, 225, 116, fade(399, 108, [[0, "#848f95"], [0.2, "#c9d1d2"], [0.91, "#d1d4d2"], [1, "#899698"]]));
  for (let x = 221; x < 440; x += 35.7) {
    rect(x - 1, 399, 2, 109, "#596065");
    rect(x + 1, 399, 1, 109, "#ededed");
  }
  rect(441, 396, 504, 116, "#87898a");
  for (const center of [431, 476]) {
    rect(441, center - 15, 504, 30, fade(center - 15, 30, [[0, "#34323500"], [0.5, "#2d2b325c"], [1, "#34323500"]]));
    for (let i = 0; i < 72; i++) {
      const start = 441 + rand() * 450, length = Math.min(945 - start, 8 + rand() * 101);
      rect(start, center - 8 + rand() * 16, length, 0.3 + rand() * 0.7, "#121c231f");
    }
  }
  for (let i = 0; i < (detail ? 5200 : 1300); i++) rect(441 + rand() * 501, 399 + rand() * 109, 0.51 + rand() * 1.28, 0.64 + rand() * 0.91, rand() > 0.41 ? "#14191f29" : "#f6f6ee49");
  rect(948, 397, 76, 58, "#11794b");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 15px Arial, sans-serif";
  ctx.fillStyle = "#f6f4e9";
  ctx.fillText("USCITA", 985, 412, 60);
  rect(982, 422, 6, 20, "#f6f4e9");
  for (let j = 0; j < 13; j++) for (const side of [-1, 1]) {
    rect(982 + side * (12 - j), 428 + j, 6, 4, "#f6f4e9");
  }
  const map = new CanvasTexture(canvas);
  map.name = "monza-straight-panels";
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = detail ? 8 : 2;
  return map;
}
function surfaceAtlas() {
  const w = 256, h = 128, data2 = new Uint8Array(w * h * 4);
  let seed = 1922;
  for (let row = 0; row < h; row++) for (let col = 0; col < w; col++) {
    const x = col * 4 + 2, y = row * 4 + 2, at = ((h - 1 - row) * w + col) * 4;
    const grit = ((seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) >>> 24) / 255 - 0.5;
    let height = 128, rough = 159, metal = 28;
    if (y < 128) {
      height += grit * 74;
      rough = 232 + grit * 33;
      metal = 0;
    } else if (y < 224) {
      const flute = Math.sin((y - 133) * Math.PI / 6);
      height += flute * 79;
      rough = 137 + flute * 26;
      metal = 126;
    } else if (y < 396) {
      rough = 151;
      metal = 12;
    } else if (x < 216) {
      height += row % 2 ? 52 : -46;
      rough = 151;
      metal = 103;
    } else if (x < 441) {
      height = Math.abs((x - 221) % 35.7) < 3 ? 71 : 128;
      rough = 152;
      metal = 116;
    } else if (x < 945) {
      const band = Math.min(Math.abs(y - 431), Math.abs(y - 476));
      height += grit * 92;
      rough = 217 + grit * 52 - 36 * Math.max(0, 1 - band / 13);
      metal = 0;
    }
    data2[at] = height;
    data2[at + 1] = rough;
    data2[at + 2] = metal;
    data2[at + 3] = 255;
  }
  const map = new DataTexture(data2, w, h);
  map.name = "monza-straight-surface";
  map.generateMipmaps = true;
  map.magFilter = LinearFilter;
  map.minFilter = LinearMipmapLinearFilter;
  map.needsUpdate = true;
  return map;
}
function architecture(path) {
  const { get, step } = path, origin = get(0);
  const positions = [], indices = [], trim = [], colors = [], uv = [], tint = new Color();
  let target = indices;
  function close(draw) {
    const previous = target;
    target = trim;
    draw();
    target = previous;
  }
  const level = (at) => {
    const i = Math.floor(at / step), t = at / step - i;
    return get(i).y * (1 - t) + get(i + 1).y * t;
  };
  let grade = 0, base = 0;
  function frame(start, end2, horizontal = false) {
    const from = level(start);
    const to = level(end2);
    grade = horizontal || start === end2 ? 0 : (to - from) / (end2 - start);
    base = horizontal ? (from + to) * 0.5 : from - grade * start;
  }
  function ground(surface, x, s) {
    const east = origin.x + x * origin.rx + s * origin.rz, south = origin.z + x * origin.rz - s * origin.rx;
    const y = surface(east, south) - base - s * grade;
    return Number.isFinite(y) ? y : -0.3;
  }
  function vertex([x, h, s], r, g, b) {
    positions.push(origin.x + x * origin.rx + s * origin.rz, base + h + s * grade, origin.z + x * origin.rz - s * origin.rx);
    colors.push(r, g, b);
  }
  function face(a, b, c, d, color, region = "plain", shade = 1) {
    const start = positions.length / 3;
    tint.setHex(color).multiplyScalar(shade);
    const r = Math.round(tint.r * 65535), g = Math.round(tint.g * 65535), bl = Math.round(tint.b * 65535);
    vertex(a, r, g, bl);
    vertex(b, r, g, bl);
    vertex(c, r, g, bl);
    vertex(d, r, g, bl);
    uv.push(...corners[region]);
    target.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  function fascia(x, lo, hi, first, last, color, region, shade) {
    const a = x < 0 ? first : last, b = x < 0 ? last : first;
    face([x, lo, a], [x, lo, b], [x, hi, b], [x, hi, a], color, region, shade);
  }
  function end(s, x1, x2, lo, hi, color, region, shade) {
    face([x1, lo, s], [x2, lo, s], [x2, hi, s], [x1, hi, s], color, region, shade);
  }
  function lid(x1, x2, h, a, b, color, region, shade) {
    face([x1, h, a], [x2, h, a], [x2, h, b], [x1, h, b], color, region, shade);
  }
  const crossCorners = [[1, 1], [-1, 1], [-1, -1], [1, -1]];
  const sectionA = crossCorners.map(() => [0, 0, 0]), sectionB = crossCorners.map(() => [0, 0, 0]);
  function beam([a, b, c], [x, y, z], width, color) {
    const dx = x - a, dy = y - b, dz = z - c, length = Math.hypot(dx, dy, dz), run = Math.hypot(dx, dz);
    if (length < 1e-4) return;
    const r = width / 2, lx = run ? -dz * r / run : r, lz = run ? dx * r / run : 0;
    const mx = dy * lz / length, my = (dz * lx - dx * lz) / length, mz = -dy * lx / length;
    for (let k = 0; k < 4; k++) {
      const p = crossCorners[k][0], q = crossCorners[k][1], first = sectionA[k], last = sectionB[k];
      first[0] = a + p * lx + q * mx;
      first[1] = b + q * my;
      first[2] = c + p * lz + q * mz;
      last[0] = x + p * lx + q * mx;
      last[1] = y + q * my;
      last[2] = z + p * lz + q * mz;
    }
    for (let k = 0; k < 4; k++) {
      const n = (k + 1) % 4;
      face(sectionA[k], sectionA[n], sectionB[n], sectionB[k], color);
    }
  }
  function build(scene, material, name) {
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new Uint16BufferAttribute(colors, 3, true));
    g.setAttribute("uv", new Uint16BufferAttribute(uv, 2, true));
    const Index = positions.length / 3 <= 65535 ? Uint16Array : Uint32Array;
    const order = new Index(indices.length + trim.length);
    order.set(indices);
    order.set(trim, indices.length);
    g.setIndex(new BufferAttribute(order, 1));
    buildCircuitNormals(g);
    g.computeBoundingSphere();
    g.userData.coarse = indices.length;
    g.setDrawRange(0, g.index.count);
    const mesh = new Mesh(g, material);
    mesh.name = "monza-" + name;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    positions.length = indices.length = trim.length = colors.length = uv.length = 0;
    scene.add(mesh);
    return mesh;
  }
  return { frame, ground, face, fascia, end, lid, beam, close, build };
}
function pitWall(batch, path, detail) {
  const { frame, fascia, lid, end, close } = batch;
  const span = path.step, edge2 = path.get(0).width + 5.52, skin = edge2 - 0.161;
  const start = -Math.floor(118 / span), last = Math.floor(173 / span);
  for (let i = start; i < last; i++) {
    const a = i * span, b = a + span;
    frame(a, b);
    const joint = i % 2 === 0;
    fascia(skin, -0.045, 1.011, a, b, white, joint ? "concrete" : "concreteReverse", 0.9 + 0.067 * Math.sin(i * 21));
    lid(skin, edge2 + 0.09, 1.015, a, b, alloy);
    fascia(skin - 4e-3, 0.937, 1.015, a, b, ice);
    close(() => fascia(skin - 5e-3, 0.051, 0.092, a, b, slate));
    if (joint) fascia(skin - 6e-3, 0.016, 1.012, a, a + 0.021, ink);
    if (i === start || i === last - 1) end(i === start ? a : b, skin, edge2 + 0.09, -0.045, 1.015, alloy);
    const group = Math.floor(i / 2), k = (group % 6 + 6) % 6;
    if ((k === 0 || k === 1) && !(b > 57 && a < 91) && i + 2 <= last) {
      const x = skin - 0.018, begin = group * span * 2 + 0.25, finish = begin + span * 2 - 0.5;
      if (joint) {
        frame(begin, finish);
        fascia(x, 0.14, 0.895, begin, finish, white, k ? "circuit" : group % 12 ? "speed" : "pits");
        lid(x, skin, 0.896, begin, finish, alloy);
      }
    } else if (k === 3) {
      for (let row = 0; row < 3; row++) fascia(skin - 8e-3, 0.279 + row * 0.112, 0.391 + row * 0.112, a, b, paint[row]);
    }
    if (!detail || !joint) continue;
    frame(a, b);
    close(() => {
      fascia(skin - 9e-3, 0.916, 1.026, a - 0.061, a + 0.065, alloy);
      fascia(skin - 0.012, 0.955, 1.004, a - 0.024, a + 0.024, slate);
      lid(skin - 9e-3, edge2 + 0.073, 1.026, a - 0.061, a + 0.065, ice);
    });
  }
}
function serviceLane(batch, wall, bay, detail) {
  const { frame, face, lid, close } = batch;
  const left = wall + 1.813, right = wall + 5.559;
  for (let i = -10; i < 16; i++) {
    const a = (i - 0.5) * bay, b = a + bay;
    frame(a, b);
    const h = 15e-4, blend = 0.938 + 0.038 * Math.sin(i * 2.8);
    face([left, h, a], [left, h, b], [right, h, b], [right, h, a], white, i % 2 ? "laneReverse" : "lane", blend);
    const x = wall + 5.79;
    face([x, h, a], [x, h, b], [x + 0.185, h, b], [x + 0.185, h, a], alloy, "grille");
    close(() => {
      for (const edge2 of [x - 0.013, x + 0.185]) lid(edge2, edge2 + 0.014, h + 2e-3, a, b, alloy);
      if (!detail) return;
      for (let j = 0; j < 6; j++) {
        const s = a + bay * j / 6;
        lid(x, x + 0.185, h + 4e-3, s, s + 0.032, ice);
      }
      if ((i + 12) % 3 !== 1) return;
      const mid = (a + b) * 0.5;
      lid(right - 0.341, right - 0.062, h + 3e-3, mid - 0.32, mid + 0.32, slate);
      lid(right - 0.329, right - 0.071, h + 5e-3, mid - 0.308, mid + 0.308, alloy, "grille");
    });
  }
}
function garageRow(batch, wall, detail) {
  const { frame, fascia, lid, end, beam, face, close } = batch, front = wall + 12.02, lip = front - 4.272;
  let a = -98.15;
  for (let section = -8; section < 12; section++) {
    const extension = section >= 8, pitch = extension ? 12.5 : 196.3 / 16, b = a + pitch;
    const roof = extension ? 12.33 : 11.77, press = [-7, 1, 5].includes(section);
    frame(a, b);
    for (const level of [4.64, 8.08, roof]) {
      if (level === 8.08 && [0, 4, 6, 9].includes(section) || level === roof && press) continue;
      fascia(lip, level - 0.209, level + 4e-3, a + 0.014, b - 0.014, white, "ribs");
      fascia(lip, level + 5e-3, level + 0.097, a, b, level === roof ? rosso : ice);
      if (!detail) continue;
      close(() => {
        lid(lip, lip + 0.156, level + 0.103, a, b, alloy);
        for (let bay = 0; bay < 3; bay++) {
          const s = a + pitch * bay / 3;
          fascia(lip - 0.013, level - 0.217, level + 0.108, s - 0.031, s + 0.031, slate);
        }
      });
    }
    const high = roof + 0.16, inner = front + 5.85, rear = front + 12.38;
    const crown = high + 2.04, eave = high + 1.14;
    for (const x of [inner, rear]) {
      beam([x, eave, a], [x, eave, b], 0.126, alloy);
      if (detail) close(() => beam([x, high + 0.18, a], [x, high + 0.18, b], 0.09, slate));
    }
    const middle = (inner + rear) / 2;
    beam([middle, crown, a], [middle, crown, b], 0.152, ice);
    if (section >= 4 && section <= 7) {
      for (const x of [inner, rear]) {
        const steps = detail ? 3 : 1;
        for (let j = 0; j < steps; j++) {
          const s = a + j * pitch / steps, t = a + (j + 1) * pitch / steps;
          face([x, eave + 0.077, s], [middle, crown + 0.077, s], [middle, crown + 0.077, t], [x, eave + 0.077, t], ice, "plain", 0.93 + 0.028 * (j % 2));
          if (detail) close(() => beam([x, eave + 0.085, s], [middle, crown + 0.085, s], 0.038, alloy));
        }
        fascia(x, eave - 0.171, eave + 0.078, a, b, ice);
      }
    }
    for (let j = 0; j <= (section === 11 ? 3 : 2); j++) {
      const s = a + pitch * j / 3;
      for (const x of [inner, rear]) {
        beam([x, high - 0.012, s], [x, eave, s], 0.146, alloy);
        beam([x, eave, s], [middle, crown, s], 0.117, ice);
        if (!detail) continue;
        close(() => {
          beam([x, eave, s], [middle, high + 0.946, s], 0.092, alloy);
          beam([(x + middle) / 2, (eave + crown) / 2, s], [middle, high + 0.946, s], 0.074, ice);
        });
      }
      if (detail) close(() => beam([middle, high + 0.946, s], [middle, crown, s], 0.077, ice));
    }
    if (section === 8) {
      for (const [x, h] of [[inner, eave], [middle, crown], [rear, eave]]) beam([x, h - 0.56, a], [x, h, a], 0.158, slate);
    }
    if (!press) {
      const soffit = roof + 0.99 - 1.73 * Math.sin(0.064), outer = front - 2.44 - 1.73 * Math.cos(0.064);
      fascia(outer - 0.015, soffit - 0.088, soffit + 0.082, a, b, alloy);
      if (detail) for (let j = 0; j < 3; j++) {
        const s = a + j * pitch / 3;
        face(
          [outer, soffit - 0.087, s],
          [outer, soffit - 0.087, s + pitch / 3],
          [outer + 3.445, soffit + 0.134, s + pitch / 3],
          [outer + 3.445, soffit + 0.134, s],
          white,
          "panels",
          0.74
        );
      }
    }
    if (section === -8 || section === 11) {
      const sign = section === -8 ? -1 : 1, s = (sign < 0 ? a : b) + sign * 0.328, mid = front + 6.38;
      const from = mid - 4.86, to = mid + 4.86, base = roof - 0.184, top = base + 1.43, back = s - sign * 0.201;
      end(s, from, to, base, top, slate);
      end(s + sign * 0.026, sign < 0 ? from + 0.09 : to - 0.09, sign < 0 ? to - 0.09 : from + 0.09, base + 0.08, top - 0.084, white, "speed");
      lid(from, to, top, back, s + sign * 0.036, ice);
      end(back, from, to, base, top, slate, "panels");
      for (const x of [from, to]) fascia(x, base, top, back, s, alloy);
      for (const x of [from + 0.28, mid, to - 0.28]) {
        beam([x, roof + 0.064, back], [x, top - 0.07, back], 0.129, alloy);
        beam([x, top - 0.31, back], [x, roof + 0.125, back - sign * 0.853], 0.087, alloy);
      }
    }
    if (detail) close(() => {
      for (const level of [8.08, roof]) for (let j = 0; j < 3; j++) {
        const s = a + j * pitch / 3;
        lid(front - 3.855, front - 2.175, level - 0.171, s + 0.013, s + pitch / 3 - 0.013, white, "panels", 0.76);
      }
      for (const level of [6.36, 9.94]) {
        const h = level - 0.98, x = front - 4.148;
        fascia(x, h - 0.072, h + 0.071, a + 0.02, b - 0.02, white, "grille");
        const tilt = level < 8 ? 0.201 : 0.201 * 0.69;
        const pane = (rise) => front - 1.13 - 0.555 / Math.cos(tilt) - rise * Math.tan(tilt);
        const strip = (lo, hi, s, t, offset, color, region) => {
          const lower = pane(lo) - offset, upper = pane(hi) - offset;
          face([lower, level + lo, t], [lower, level + lo, s], [upper, level + hi, s], [upper, level + hi, t], color, region);
        };
        for (let i = 0; i < 8; i++) {
          const s = a + pitch * i / 8 + 0.046, t = a + pitch * (i + 1) / 8 - 0.046;
          strip(-1.355, -1.057, s, t, 0.021, alloy, "panels");
          strip(0.475, 0.509, s, t, 0.034, ice);
          strip(1.324, 1.438, s, t, 0.025, slate);
        }
        const sill = pane(-1.058);
        lid(sill - 0.144, sill, level - 1.056, a, b, ice);
      }
    });
    a = b;
  }
}
function grandstand(batch, wall, bay, detail) {
  const { frame, fascia, lid, end, beam, close } = batch, back = -wall - 15.72;
  for (let section = -9; section <= 10; section++) {
    if (section === -5 || section === 4) continue;
    const central = section >= -4 && section <= 3, wing = section > 4;
    const a = (section - 0.5) * bay, b = a + bay, front = central ? -wall + 0.57 : wing ? -wall - 2.51 : -wall - 1.6;
    const ridge = central ? 17.2 : wing ? 12.52 : 13.71;
    frame(a, b);
    fascia(front + 0.145, ridge - 0.646, ridge - 0.033, a + 0.025, b - 0.025, central ? 5664900 : white, "ribs");
    if (central) {
      const x2 = back + 5.963;
      if (section !== -3 && section !== 1) {
        fascia(x2, 8.805, 9.522, a + 0.042, b - 0.042, 4085351, "panels");
        for (let slot = 0; slot < 3; slot++) {
          const start = a + bay * slot / 3;
          fascia(x2 + 0.011, 8.941, 9.343, start + 0.14, start + bay / 3 - 0.14, white, "grille");
        }
      }
      if (section === -4 || section === 3) {
        const side = section === -4 ? -1 : 1, cap = (side < 0 ? a : b) + side * 0.068;
        const near = back + 4.82, far = back - 4.48;
        end(cap, far, near, 9.14, 13.37, white, "panels");
        const first = side < 0 ? far + 0.124 : near - 0.124, last = side < 0 ? near - 0.124 : far + 0.124;
        end(cap + side * 0.025, first, last, 10.54, 11.916, white, "central");
        for (const h of [9.351, 12.324]) end(cap + side * 0.014, far + 0.35, near - 0.35, h, h + 0.702, white, "grille");
        for (const x3 of [far, near]) beam([x3, 9.046, cap], [x3, 13.52, cap], 0.137, ice);
        lid(far, near, 13.52, cap - 0.213, cap + 0.213, alloy);
      }
    }
    if (!detail) continue;
    fascia(front + 0.209, ridge - 0.645, ridge - 0.014, a - 0.022, a + 0.022, alloy);
    const x = -wall - 2.927;
    fascia(x, 0.027, 1.731, a + 0.018, b - 0.018, white, section % 2 ? "concreteReverse" : "concrete", 0.87 + 0.066 * Math.cos(3.31 * section));
    fascia(x + 8e-3, 0.46, 0.527, a, b, slate);
    fascia(x + 8e-3, 1.699, 1.798, a, b, alloy);
  }
  for (const section of [-10, -5, 4, 11]) {
    const mid = section * bay, front = -wall - 3.26;
    frame(mid - bay * 0.5, mid + bay * 0.5);
    const face = front + 0.234;
    for (const side of [-1, 1]) {
      const s = mid + side * 0.547;
      fascia(face, 0.013, 1.872, s - 0.526, s + 0.526, slate, "panels");
      fascia(face + 0.014, 1.04, 1.686, s - 0.414, s + 0.414, ink, "grille");
      fascia(face + 0.017, 0.819, 0.91, s - 0.471, s + 0.471, ice);
      if (detail) close(() => {
        beam([face + 0.043, 0.857, s - 0.42], [face + 0.043, 0.857, s + 0.42], 0.059, alloy);
        for (const h of [0.317, 1.583]) fascia(face + 0.022, h, h + 0.144, s + side * 0.46 - 0.029, s + side * 0.46 + 0.029, alloy);
      });
      const from = mid + side * 1.356, to = mid + side * (bay * 0.5 - 0.035), base = front + 0.33;
      fascia(base, 0.012, 3.295, Math.min(from, to), Math.max(from, to), white, "concrete");
      fascia(base + 0.017, 3.074, 3.118, Math.min(from, to), Math.max(from, to), alloy);
      fascia(base + 0.017, 3.171, 3.229, Math.min(from, to), Math.max(from, to), verde);
    }
    fascia(face + 0.024, 1.618, 1.931, mid - 0.211, mid + 0.211, white, "exit");
  }
}
function podiumTrim(batch, wall, detail) {
  const { frame, face, end, beam, lid, close } = batch;
  const station = 81, center = wall - 1.87, top = 8.12, root = wall + 8.17, sections = detail ? 36 : 18;
  frame(station - 2.865, station + 2.865, true);
  const rim = (theta, r, up) => [center - r * Math.cos(theta), top + up, station + r * Math.sin(theta)];
  const section = detail ? [[2.812, -0.59], [2.957, -0.539], [3.031, -0.412], [3.036, -0.264], [2.977, -0.159], [2.849, -0.096]] : [[2.812, -0.59], [3.016, -0.457], [3.016, -0.241], [2.849, -0.096]];
  const tone = (k, color) => k === 1 ? 9048860 : k === section.length - 1 ? 14697529 : color;
  for (let i = 0; i < sections; i++) {
    const a = (i / sections - 0.5) * Math.PI, b = ((i + 1) / sections - 0.5) * Math.PI;
    for (let k = 1; k < section.length; k++) {
      const p = section[k - 1], q = section[k];
      face(rim(a, ...p), rim(b, ...p), rim(b, ...q), rim(a, ...q), tone(k, rosso));
    }
    const dark2 = i >= sections / 6 && i < 5 * sections / 6;
    face(rim(a, 2.91, -0.124), rim(b, 2.91, -0.124), rim(b, 2.91, 0.218), rim(a, 2.91, 0.218), dark2 ? ink : ice);
    face(rim(a, 2.91, 0.218), rim(b, 2.91, 0.218), rim(b, 2.812, 0.218), rim(a, 2.812, 0.218), alloy);
    if (detail && i % 3 === 0) {
      const angle = a + 3e-3;
      close(() => face(rim(a, 2.914, -0.117), rim(angle, 2.914, -0.117), rim(angle, 2.914, 0.216), rim(a, 2.914, 0.216), slate));
    }
  }
  for (const side of [-1, 1]) {
    const along = (r) => station + side * r;
    for (let k = 1; k < section.length; k++) {
      const [r, h] = section[k - 1], [radius, level] = section[k];
      face([center, top + h, along(r)], [root, top + h, along(r)], [root, top + level, along(radius)], [center, top + level, along(radius)], tone(k, rosso));
    }
    const s = along(2.91);
    end(s, center, root, top - 0.124, top + 0.218, ink);
    lid(center, root, top + 0.218, s, s - side * 0.086, alloy);
    if (!detail) continue;
    close(() => {
      for (let k = 0; k < 6; k++) {
        const x = center + (root - center) * (k + 0.5) / 6;
        end(s + side * 9e-3, x - 0.034, x + 0.034, top - 0.12, top + 0.206, slate);
        for (const h of [top - 0.057, top + 0.158]) end(s + side * 0.014, x - 0.017, x + 0.017, h - 0.016, h + 0.016, alloy);
      }
      for (const x of [root - 1.17, root - 4.85, center + 0.76]) {
        beam([x, top - 0.477, along(2.948)], [x, top - 0.625, along(2.571)], 0.106, alloy);
        beam([x, top - 0.625, along(2.571)], [x, top - 0.51, along(2.273)], 0.106, slate);
      }
    });
  }
}
function entrancePlatforms(batch, surface, wall, rail, detail) {
  const { frame, ground, face, fascia, lid, end, beam, close } = batch;
  const front = wall + 12.02, center = front + 6.38, top = 0.014;
  for (const [side, station] of [[-1, -98.15], [1, 148.15]]) {
    frame(station, station, true);
    const at = (run) => station + side * run;
    const sample = (x, run) => ground(surface, x, at(run));
    const first = rail + 12.18, last = front + 12.981, edge2 = 3.482, half = 1.552;
    const pad = [];
    for (const x of [first, center - half, center, center + half, last]) {
      for (const run of [0.113, edge2 / 2, edge2]) pad.push(sample(x, run));
    }
    const footing = Math.min(...pad, top - 0.22) - 0.41;
    const light = 14266698;
    lid(first, last, top, at(0.113), at(edge2), white, "concrete");
    end(at(edge2), first, last, footing, top, alloy, "concrete");
    for (const x of [first, last]) fascia(x, footing, top, at(0.113), at(edge2), alloy, "concrete");
    for (const sign of [-1, 1]) {
      const x = center + sign * half, across = sign < 0 ? first : last;
      for (const h of [0.516, 1.048]) beam([x, h, at(edge2)], [across, h, at(edge2)], 0.067, ice);
      for (let j = 0; j <= 3; j++) {
        const column = x + (across - x) * j / 3;
        beam([column, top - 0.015, at(edge2)], [column, 1.077, at(edge2)], 0.078, alloy);
        if (detail) close(() => lid(column - 0.101, column + 0.101, top + 9e-3, at(edge2 - 0.098), at(edge2 + 0.098), slate));
      }
      const guard = center + sign * 2.47;
      for (const [start, stop, tone] of [[top, 0.146, slate], [0.146, 0.51, rosso], [0.51, 0.68, ice], [0.68, 0.981, rosso]]) {
        beam([guard, start, at(2.353)], [guard, stop, at(2.353)], 0.132, tone);
      }
      lid(guard - 0.066, guard + 0.066, 0.981, at(2.287), at(2.419), alloy);
    }
    for (const h of [0.516, 1.048]) beam([last, h, at(0.132)], [last, h, at(edge2)], 0.067, ice);
    for (const run of [0.148, 1.81]) beam([last, top, at(run)], [last, 1.071, at(run)], 0.078, alloy);
    const depth = 0.326, landing = 1.31;
    const risers = (y) => Math.max(1, Math.min(24, Math.round(Math.abs(top - y) / 0.172)));
    let count = risers(sample(center, edge2)), height, foot, heights;
    for (let iteration = 0; iteration < 4; iteration++) {
      foot = edge2 + count * depth;
      heights = [];
      for (const dx of [-half, 0, half]) for (const s of [0, landing * 0.5, landing]) heights.push(sample(center + dx, foot + s));
      height = Math.max(...heights) + 0.043;
      const n = risers(height);
      if (count === n || iteration === 3) break;
      count = n;
    }
    const left = center - half, right = center + half, base = Math.min(...heights, top) - 0.264;
    const rise = (top - height) / count;
    lid(left, right, height, at(foot), at(foot + landing), white, "concrete");
    end(at(foot + landing), left, right, base, height, alloy, "concrete");
    for (const x of [left, right]) {
      fascia(x, base, height, at(foot), at(foot + landing), alloy);
      for (const h of [0.516, 1.048]) beam([x, top + h, at(edge2)], [x, height + h, at(foot)], 0.063, ice);
      beam([x, top - 0.136, at(edge2)], [x, height - 0.136, at(foot)], 0.149, slate);
      const intervals = Math.max(1, Math.ceil(count / 4));
      for (let i = 0; i <= intervals; i++) {
        const fraction = i / intervals, station2 = at(edge2 + (foot - edge2) * fraction), up = top - (top - height) * fraction;
        beam([x, up - 0.156, station2], [x, up + 1.078, station2], 0.069, alloy);
      }
    }
    if (detail && Math.abs(rise) > 0.078 && Math.abs(rise) < 0.225) {
      for (let i = 0; i < count; i++) {
        const y = top - (i + 1) * rise, s = edge2 + depth * i;
        lid(left, right, y, at(s), at(s + depth), ice);
        end(at(s), left, right, y, y + rise, alloy);
        close(() => lid(left + 0.052, right - 0.052, y + 5e-3, at(s + depth - 0.084), at(s + depth - 0.029), i === 0 || i === count - 1 ? light : slate));
      }
    } else face([left, top, at(edge2)], [right, top, at(edge2)], [right, height, at(foot)], [left, height, at(foot)], alloy, "ribs");
  }
}
function addMonzaStraight(scene, path, settings) {
  const detail = settings.quality > 0.8, wall = path.track.width + 5.52;
  const bay = Math.max(1, Math.round(12 / path.step)) * path.step;
  const map = makeAtlas(detail), surface = detail && map ? surfaceAtlas() : null;
  const material = new MeshStandardMaterial({
    map,
    vertexColors: true,
    side: DoubleSide,
    roughnessMap: surface,
    roughness: surface ? settings.wet ? 0.56 : 0.96 : settings.wet ? 0.39 : 0.71,
    metalnessMap: surface,
    metalness: surface ? 0.73 : 0,
    bumpMap: surface,
    bumpScale: settings.wet ? 2e-3 : 4e-3,
    envMapIntensity: settings.wet ? 0.48 : 0.24
  });
  material.name = "monza-straight-cladding";
  if (map) {
    let release = function() {
      if (released) return;
      released = true;
      material.removeEventListener("dispose", release);
      map.dispose();
      surface?.dispose();
    };
    const dispose = scene.userData.dispose;
    let released = false;
    material.addEventListener("dispose", release);
    scene.userData.dispose = () => {
      release();
      dispose?.();
    };
  }
  const structures = architecture(path), trackside = architecture(path), rail = path.get(0).width + 5.52;
  garageRow(structures, wall, detail);
  grandstand(structures, rail, bay, detail);
  podiumTrim(structures, wall, detail);
  pitWall(trackside, path, detail);
  serviceLane(trackside, rail, bay, detail);
  const skyline = structures.build(scene, material, "straight-roofs");
  let panels;
  const fit = scene.userData.fitMonzaStairs;
  const finish = () => {
    panels = trackside.build(scene, material, "straight-parapet");
  };
  if (fit) {
    scene.userData.fitMonzaStairs = (surface2) => {
      fit(surface2);
      entrancePlatforms(trackside, surface2, wall, rail, detail);
      finish();
    };
  } else finish();
  const origin = path.get(0), update = scene.userData.update;
  function show(mesh, distance, limit, near) {
    mesh.visible = distance < (limit + (mesh.visible ? 12 : 0)) ** 2;
    if (!mesh.visible) return;
    const g = mesh.geometry, full = g.index.count;
    const count = distance < (near + (g.drawRange.count === full ? 8 : 0)) ** 2 ? full : g.userData.coarse;
    if (count !== g.drawRange.count) g.setDrawRange(0, count);
  }
  scene.userData.update = (sim) => {
    update?.(sim);
    const dx = sim.x - origin.x, dz = sim.z - origin.z;
    const right = dx * origin.rx + dz * origin.rz, station = dx * origin.rz - dz * origin.rx;
    const lateral = Math.max(0, -33 - right, right - 37), longitudinal = Math.max(0, -129 - station, station - 187);
    const distance = lateral * lateral + longitudinal * longitudinal;
    show(skyline, distance, 568, detail ? 128 : 82);
    if (panels) show(panels, distance, 318, detail ? 94 : 62);
  };
}

// monza-drainage.js
var surveyZone = [2967, 3087];
var drainShoulder = 1.16;
var profiles = /* @__PURE__ */ new WeakMap();
var drainGrate = Object.freeze({ halfWidth: 0.151, halfLength: 0.77 });
var effects = {
  poolNear: 7,
  poolFar: 49,
  poolInner: 0.52,
  poolOuter: 0.98,
  poolMM: 0.72,
  drainNear: 1.25,
  drainFar: 6.6,
  drainInner: 0.78,
  drainOuter: 1.04,
  capture: 0.72
};
function monzaDrainage(path) {
  if (path?.track?.id !== "IT") return null;
  if (profiles.has(path)) return profiles.get(path);
  const { step, count, get, track } = path;
  if (!(step > 0 && count > 0 && typeof get === "function")) return null;
  const probe = Math.max(1, Math.round(22 / step));
  const start = Math.max(probe, Math.ceil(surveyZone[0] / step - 0.5));
  const end = Math.min(count - probe - 2, Math.floor(surveyZone[1] / step - 0.5));
  function edgeHeight(row, side) {
    return row.y - side * ((row.width ?? track.width) + drainShoulder) * (row.bank ?? 0);
  }
  function level(index, side) {
    return (edgeHeight(get(index), side) + edgeHeight(get(index + 1), side)) * 0.5;
  }
  let site = null, bottom = Infinity;
  for (let index = start; index <= end; index++) {
    const row = get(index), next = get(index + 1);
    const crossfall = ((row.bank ?? 0) + (next.bank ?? 0)) * 0.5, side = Math.sign(crossfall);
    if (Math.abs(crossfall) < 15e-4) continue;
    const height = level(index, side);
    if (height >= bottom || level(index - probe, side) - height < 0.016 || level(index + probe, side) - height < 0.016) continue;
    const shoulderInset = side < 0 ? row.railInsetLeft ?? 0 : row.railInsetRight ?? 0;
    const nextInset = side < 0 ? next.railInsetLeft ?? 0 : next.railInsetRight ?? 0;
    if (Math.max(shoulderInset, nextInset) > 5.52 - drainShoulder - 0.45) continue;
    bottom = height;
    site = { index, station: (index + 0.5) * step, side, shoulder: drainShoulder, source: "estimated" };
  }
  if (site) Object.freeze(site);
  profiles.set(path, site);
  return site;
}
function shaderCode(wgsl) {
  const signature = wgsl ? "fn monzaWaterDepth(base:f32,station:f32,shoulder:f32,site:vec2f)->f32" : "float monzaWaterDepth(float base,float station,float shoulder,vec2 site)";
  const binding = wgsl ? "let" : "float", n = (key) => effects[key].toFixed(3);
  return `${signature}{
    ${binding} distanceToOutlet=abs(station-site.x);
    ${binding} edge=shoulder*site.y;
    if(distanceToOutlet>=${n("poolFar")}||edge<=${n("poolInner")}){return base;}
    ${binding} pool=(1.-smoothstep(${n("poolNear")},${n("poolFar")},distanceToOutlet))*smoothstep(${n("poolInner")},${n("poolOuter")},edge);
    ${binding} drain=(1.-smoothstep(${n("drainNear")},${n("drainFar")},distanceToOutlet))*smoothstep(${n("drainInner")},${n("drainOuter")},edge);
    return (base+${n("poolMM")}*pool)*(1.-${n("capture")}*drain);
  }`;
}
var circuitDrainageGLSL = shaderCode(false);
var circuitDrainageWGSL = shaderCode(true);

// monza-detail.js
var pitSpan = [150, 218];
var roundRow = (station, step) => Math.round(station / step);
var sides = [-1, 1];
var ivory = 15263193;
var green = 554065;
var red = 13185586;
var coal = 2566443;
var mix = (a, b, t) => a + (b - a) * t;
function finalApron(track) {
  const bend = track.landmarks.at(-1);
  return [bend.entry + 29, bend.exit + 36];
}
function fitMonzaEdges(points, step, track) {
  const [before, after] = pitSpan;
  const [begin, end] = finalApron(track);
  const hard = [[-1, begin, end], [1, track.length - before, track.length], [1, 0, after]];
  for (const [index, side, start, tail] of [[0, -1, -18, 0], [1, -1, -23, 26], [4, 1, -22, 24]]) {
    const bend = track.landmarks[index];
    hard.push([side, bend.distance + start, bend.exit + tail]);
  }
  for (let index = 0; index < points.length; index++) {
    const point = points[index];
    point.gravelSide = Math.abs(point.curve) > 4e-3 ? -Math.sign(point.curve) : 0;
    point.apronMask = 0;
    const station = (index + 0.5) * step;
    for (const [side, first, last] of hard) {
      if (station < first || station >= last) continue;
      point.apronMask |= side < 0 ? 1 : 2;
      if (point.gravelSide === side) point.gravelSide = 0;
    }
  }
}
function strips(scene, path, material, tag) {
  const { step, get } = path, positions = [], colors = [], indices = [], tint = new Color();
  const wall = path.track.width + 5.52;
  const height = (row, x) => row.y - row.bank * Math.max(-wall, Math.min(x, wall));
  function vertex(at, side, offset, rise) {
    const i = Math.floor(at / step), t = at / step - i, p = get(i), q = get(i + 1);
    const a = side * (p.width + offset), b = side * (q.width + offset);
    positions.push(mix(p.x + p.rx * a, q.x + q.rx * b, t), mix(height(p, a), height(q, b), t) + rise, mix(p.z + p.rz * a, q.z + q.rz * b, t));
    colors.push(Math.round(tint.r * 65535), Math.round(tint.g * 65535), Math.round(tint.b * 65535));
  }
  function quad(a, side) {
    if (side > 0) indices.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
    else indices.push(a, a + 2, a + 1, a + 2, a + 3, a + 1);
  }
  function streak(side, start, end, low, tone, shade, topStart, topEnd) {
    const first = positions.length / 3;
    tint.setHex(tone).multiplyScalar(shade);
    vertex(start, side, 5.4, low);
    vertex(topStart, side, 5.515, low + 0.146);
    vertex(end, side, 5.4, low);
    vertex(topEnd, side, 5.515, low + 0.146);
    quad(first, side);
  }
  function strip(side, start, end, inner, outer, level, tone, shade = 1, innerEnd = inner, outerEnd = outer, top = level) {
    const span = end - start;
    if (span < 1e-4) return;
    tint.setHex(tone).multiplyScalar(shade);
    const section = (distance, t) => {
      vertex(distance, side, mix(inner, innerEnd, t), level);
      vertex(distance, side, mix(outer, outerEnd, t), top);
      if (!t) return;
      quad(positions.length / 3 - 4, side);
    };
    section(start, 0);
    for (let i = Math.floor(start / step) + 1; i * step < end - 1e-5; i++) section(i * step, (i * step - start) / span);
    section(end, 1);
  }
  function housing(side, start, end, inner, outer, low, high, tone) {
    strip(side, start, end, inner, outer, high, tone);
    strip(side, start, end, outer, inner, low, tone, 0.61);
    for (const x of [inner, outer]) strip(side, start, end, x, x, low, tone, 0.9, x, x, high);
    for (const at of [start, end]) {
      tint.setHex(tone).multiplyScalar(0.81);
      const i = positions.length / 3;
      vertex(at, side, inner, low);
      vertex(at, side, outer, low);
      vertex(at, side, inner, high);
      vertex(at, side, outer, high);
      indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
    }
  }
  function finish() {
    if (!indices.length) return;
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Uint16BufferAttribute(colors, 3, true));
    geometry.setIndex(indices);
    buildCircuitNormals(geometry);
    geometry.computeBoundingSphere();
    const mesh = new Mesh(geometry, material);
    mesh.matrixAutoUpdate = false;
    mesh.receiveShadow = true;
    mesh.name = "monza-" + tag;
    scene.add(mesh);
    return mesh;
  }
  return { strip, housing, streak, finish };
}
function pitPaint(batch, track) {
  const { strip } = batch, [before, after] = pitSpan;
  for (const direction of [1, -1]) {
    let band = function(start, end, a, b, c, d, tone, level = 9e-3, shade = 1) {
      if (direction > 0) strip(1, station(start), station(end), a, b, level, tone, shade, c, d);
      else strip(1, station(end), station(start), c, d, level, tone, shade, a, b);
    };
    const run = direction > 0 ? before : after;
    const station = (distance) => direction > 0 ? track.length - before + distance : after - distance;
    const tip = 5, first = 36, second = 71, flat = run - 19;
    const palette = [green, ivory, red];
    for (const [from, to, w0, w1] of [[tip, first, 0.015, 2.56], [first + 3, second, 0.015, 2.56], [second, flat, 2.56, 2.56]]) {
      for (let k = 0; k < 3; k++) {
        const edge2 = (index, w) => 0.19 + index * w / 3;
        band(from, to, edge2(k, w0), edge2(k + 1, w0), edge2(k, w1), edge2(k + 1, w1), palette[k]);
      }
    }
    band(flat, run, 0.19, 2.75, 0.19, 2.75, green);
    for (const offset of [0.05, 2.8]) band(tip, run, offset, offset + 0.097, offset, offset + 0.097, ivory);
    if (direction > 0) band(run - 0.16, run, 2.98, 5.16, 2.98, 5.16, ivory);
  }
}
function alboreto(batch, path, detail) {
  const { strip } = batch, { track, step } = path, [from, to] = finalApron(track);
  const first = roundRow(from, step), last = roundRow(to, step), begin = first * step, end = last * step;
  for (let i = first; i < last; i++) {
    const start = i * step, finish = start + step;
    const tone = 0.952 + 0.046 * Math.cos(i * 8.568);
    strip(-1, start, finish, 1.57, 2.31, 6e-3, 2253645, tone);
    strip(-1, start, finish, 2.31, 4.88, 6e-3, 6842469, tone);
    strip(-1, start, finish, 4.88, 5.44, 6e-3, 5001549, tone);
    if (i % 11 === 0) strip(-1, start, start + 0.031, 2.32, 4.85, 9e-3, 3948605);
  }
  strip(-1, begin, end, 2.27, 2.316, 0.01, 12764857);
  const bend = track.landmarks.at(-1), nose = bend.exit - 64;
  for (let i = 0; i < 10; i++) {
    const start = nose + i * 1.55;
    strip(-1, start, start + 1.55, 2.34, 2.72, 0.011, i % 2 ? ivory : red);
  }
  if (!detail) return;
  for (const [start, span, deflection] of [[begin + 17, 102, 1.12], [begin + 124, 141, 0.94], [end - 98, 86, 1.53]]) {
    for (const trackOffset of [0, 1.52]) {
      const edge2 = (t) => 1.75 + deflection * Math.sin(Math.PI * t) + trackOffset;
      for (let k = 0; k < 37; k++) {
        const s = start + span * k / 37, e = start + span * (k + 1) / 37;
        const a = edge2(k / 37), b = edge2((k + 1) / 37);
        strip(-1, s, e, a - 0.103, a + 0.103, 0.013, 4803654, 0.96 + 0.035 * Math.sin(k), b - 0.103, b + 0.103);
      }
    }
  }
}
function addMonzaDetails(scene, path, settings) {
  const detail = settings.quality > 0.8;
  addMonzaStraight(scene, path, settings);
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: settings.wet ? 0.43 : 0.82, side: DoubleSide, envMapIntensity: settings.wet ? 0.6 : 0.27 });
  material.name = "monza-roadside-markings";
  const pits = strips(scene, path, material, "pit-wedges");
  pitPaint(pits, path.track);
  pits.finish();
  const outer = strips(scene, path, material, "alboreto-apron");
  alboreto(outer, path, detail);
  outer.finish();
  const { speedTrap, sectors } = path.track;
  const stations = [[speedTrap, "trap"], [sectors[1], "s1"], [sectors[2], "s2"]];
  const sensors = [];
  for (const [station, name] of stations) {
    const equipment = strips(scene, path, material, "timing-" + name);
    timing(equipment, station, path, name === "trap", detail);
    const mesh = equipment.finish();
    if (mesh) sensors.push(mesh);
  }
  const drain = strips(scene, path, material, "serraglio-gutter");
  serraglio(drain, path, detail, settings.wet);
  catchFence(drain, path, detail);
  const gutter = drain.finish();
  if (gutter) sensors.push(gutter);
  const update = scene.userData.update;
  scene.userData.update = (sim) => {
    update?.(sim);
    for (const mesh of sensors) {
      const { center, radius } = mesh.geometry.boundingSphere;
      const limit = (detail ? 183 : 129) + radius + (mesh.visible ? 8 : 0);
      mesh.visible = (sim.x - center.x) ** 2 + (sim.z - center.z) ** 2 < limit * limit;
    }
  };
}
function timing(batch, station, path, trap, detail) {
  const { strip, housing } = batch, span = path.get(roundRow(station, path.step)).width;
  for (const at of trap ? [station - 6, station] : [station]) {
    for (const offset of [-0.178, 0.178]) {
      strip(1, at + offset - 0.011, at + offset + 0.011, 0.28 - 2 * span, -0.28, 6e-3, 3421753);
      if (detail) strip(1, at + offset + 0.012, at + offset + 0.026, 0.28 - 2 * span, -0.28, 6e-3, 7829106);
    }
    for (const side of sides) {
      strip(side, at - 0.188, at + 0.188, -0.307, -0.278, 6e-3, 3355703);
      strip(side, at - 0.077, at + 0.077, 0.124, 0.69, 4e-3, ivory);
      strip(side, at - 0.079, at + 0.079, 0.696, 0.774, 4e-3, red);
      housing(side, at - 0.178, at + 0.178, 5.422, 5.54, 0.96, 1.115, 5001552);
      housing(side, at - 0.063, at + 0.063, 5.438, 5.526, 1.115, 1.65, 8751237);
      housing(side, at - 0.141, at + 0.141, 5.307, 5.52, 1.35, 1.574, 12434607);
      strip(side, at - 0.112, at + 0.112, 5.306, 5.306, 1.365, coal, 1, 5.306, 5.306, 1.55);
      strip(side, at - 0.054, at + 0.054, 5.304, 5.304, 1.415, side > 0 ? 15633444 : 4020578, 1, 5.304, 5.304, 1.51);
      if (!detail) continue;
      housing(side, at - 0.165, at + 0.165, 5.237, 5.52, 1.575, 1.599, 7633528);
      housing(side, at - 0.099, at + 0.099, 5.374, 5.502, 1.133, 1.278, 3424068);
      for (const line of [1.17, 1.212]) strip(side, at - 0.071, at + 0.071, 5.372, 5.372, line, ivory, 1, 5.372, 5.372, line + 0.014);
      strip(side, at + 0.058, at + 0.071, 5.405, 5.405, 1.09, 2106147, 1, 5.405, 5.405, 1.364);
    }
  }
}
function serraglio(batch, path, detail, wet) {
  const drain = monzaDrainage(path);
  if (!drain) return;
  const { strip } = batch, { station: site, side, shoulder } = drain;
  const first = site - 51, last = site + 51;
  const span = drainGrate.halfLength + 0.012, edge2 = drainGrate.halfWidth + 8e-3;
  const concrete = wet ? 4737346 : 8618359;
  for (const [start, end] of [[first, site - span], [site + span, last]]) {
    strip(side, start, end, 0.92, 1.5, 3e-3, concrete);
    strip(side, start, end, 0.958, 1.462, 4e-3, wet ? 3685176 : 7172203);
    for (const x of [1.075, 1.348]) strip(side, start, end, x, x + 0.014, 5e-3, coal);
  }
  strip(side, site - span, site + span, 0.92, shoulder - edge2, 3e-3, concrete);
  strip(side, site - span, site + span, shoulder + edge2, 1.5, 3e-3, concrete);
  for (let i = -16; i <= 16; i++) if (i) strip(side, site + i * 3, site + i * 3 + 0.019, 0.92, 1.5, 5e-3, 4079421);
  const slots = detail ? 16 : 5;
  for (const spacing of [-39, -21, -9, 9, 21, 39]) {
    const at = site + spacing;
    strip(side, at - 0.49, at + 0.49, 0.955, 1.468, 7e-3, 3093299);
    strip(side, at - 0.45, at + 0.45, 0.989, 1.432, 9e-3, 8750204);
    strip(side, at - 0.401, at + 0.401, 1.04, 1.38, 0.011, 1185305);
    for (let bar = 0; bar < slots; bar++) {
      const start = at - 0.4 + bar * 0.8 / slots;
      strip(side, start, start + 0.46 / slots, 1.039, 1.381, 0.013, 5658960);
    }
    if (!detail) continue;
    strip(side, at - 0.404, at + 0.404, 1.19, 1.229, 0.014, 7106666);
    for (const x of [1.013, 1.404]) for (const offset of [-0.426, 0.426]) {
      strip(side, at + offset - 0.014, at + offset + 0.014, x - 0.014, x + 0.014, 0.014, coal);
    }
    for (const x of [1.07, 1.345]) {
      strip(side, at - 0.677, at - 0.448, x, x + 0.018, 0.011, 6509117);
      strip(side, at + 0.448, at + 0.738, x, x + 0.018, 0.011, 6509117);
    }
  }
}
function catchFence(batch, path, detail) {
  const { step } = path, { strip, housing, streak } = batch;
  const pitch = Math.max(1, Math.round(6 / step)) * step;
  const start = Math.ceil(2970 / pitch), end = Math.floor(3084 / pitch);
  const steel4 = 9279125, lime = 6581598, rust = 8406829;
  for (const side of sides) {
    for (let k = start; k < end; k++) {
      const a = k * pitch, b = (k + 1) * pitch, fade = (1 + Math.sin(413 * k + side)) * 0.5;
      strip(side, a, b, 5.512, 5.512, 1.022, 6449255, 1, 5.512, 5.512, 1.041);
      strip(side, a, b, 5.485, 5.485, 1.036, steel4, 1, 5.485, 5.485, 1.06);
      for (const h of [1.34, 2.27, 3.49]) {
        strip(side, a, b, 5.51, 5.51, h, 7240057, 1, 5.51, 5.51, h + 0.018);
        if (detail) strip(side, a - 0.071, a + 0.071, 5.499, 5.499, h - 0.023, steel4, 1, 5.499, 5.499, h + 0.041);
      }
      if (k % 3 === 1) {
        housing(side, a - 0.107, a + 0.107, 5.451, 5.578, 1.081, 1.257, coal);
        strip(side, a - 0.084, a + 0.084, 5.449, 5.449, 1.104, side > 0 ? ivory : 12143655, 1, 5.449, 5.449, 1.234);
      }
      if (!detail) continue;
      strip(side, a - 0.12, a + 0.12, 5.486, 5.639, 1.062, steel4);
      strip(side, a - 0.12, a + 0.12, 5.478, 5.478, 0.936, 7897475, 1, 5.478, 5.478, 1.063);
      for (const along of [-0.082, 0.082]) {
        const s = a + along;
        strip(side, s - 0.021, s + 0.021, 5.472, 5.472, 0.97, coal, 1, 5.472, 5.472, 1.013);
        strip(side, s - 0.015, s + 0.015, 5.47, 5.47, 0.979, 12370622, 1, 5.47, 5.47, 1.009);
      }
      for (let row = 0; row < 3; row++) {
        const h = 0.148 + row * 0.294;
        const s = a + 0.057 + 0.049 * row, len = 0.088 + 0.135 * fade;
        streak(side, s, s + len, h, row === 0 ? lime : rust, 0.53 + fade * 0.33, s + 0.018, s + len * 0.86);
        if (fade < 0.4) continue;
        streak(side, s + 0.235, s + 0.284, h, rust, 0.66, s + 0.215, s + 0.269);
      }
    }
  }
}

// monza.js
function profile(keys) {
  return (fraction) => {
    const progress = fraction - Math.floor(fraction);
    const upper = keys.findIndex(([station]) => station > progress);
    const [start, value] = keys[upper - 1], [stop, next] = keys[upper];
    const phase = (progress - start) / (stop - start);
    return value + (next - value) * (1 - Math.cos(phase * Math.PI)) * 0.5;
  };
}
var program = [
  [620],
  [15, 88, 1, "Rettifilo I"],
  [5.99977],
  [18, -109, 2, "Rettifilo II"],
  [33.33285],
  [105, 21],
  [156.00657],
  [300, 75, 3, "Biassono"],
  [511.0725],
  [29, -63.58534, 4, "Roggia I"],
  [16.89488],
  [32, 55.58534, 5, "Roggia II"],
  [200],
  [75, 97, 6, "Lesmo I"],
  [364.37477],
  [35, 85.22614, 7, "Lesmo II"],
  [164.8785],
  [780, -11.07074, 0, "Serraglio"],
  [610.89775],
  [68, -64.77733, 8, "Ascari I"],
  [22.52719],
  [94, 49.04988, 9, "Ascari II"],
  [19.0407],
  [87, -42.92795, 10, "Ascari III"],
  [985.15634],
  [81, 61.23084, 11, "Alboreto"],
  [121, 58.27483],
  [183, 60.99433],
  [574.4]
];
function trace(segments) {
  const points = [new Vector3()], landmarks = [];
  let heading = 0, station = 0;
  for (const [scale, angle = 0, turn, name] of segments) {
    const arc = angle * Math.PI / 180, length = arc ? Math.abs(arc) * scale : scale;
    const origin = points.at(-1), radius = scale * Math.sign(arc);
    const steps = Math.ceil(length / (angle ? Math.min(6, scale * 0.095) : 15));
    if (name) landmarks.push({ turn, name, distance: station + length / 2, radius: scale, direction: angle > 0 ? "R" : "L", entry: station, exit: station + length });
    for (let step = 1; step <= steps; step++) {
      const ratio = step / steps, theta = heading + arc * ratio;
      const east = arc ? radius * (Math.cos(heading) - Math.cos(theta)) : length * ratio * Math.sin(heading);
      const south = arc ? radius * (Math.sin(heading) - Math.sin(theta)) : -length * ratio * Math.cos(heading);
      points.push(new Vector3(origin.x + east, 0, origin.z + south));
    }
    heading += arc;
    station += length;
  }
  const finish = segments.at(-1)[0], last = Math.ceil(finish / 15);
  for (let index = 1; index < last; index++) points.at(-1 - index).set(0, 0, finish * index / last);
  points.at(-1).copy(points[0]);
  return { points, landmarks, station };
}
function traceTurns(turns, finish) {
  const segments = turns.flatMap(([straight, radius, angle, name], index) => [[straight], [radius, angle, index + 1, name]]);
  return trace([...segments, [finish]]);
}
function circuit(turns, finish, height, width) {
  const { points, landmarks } = traceTurns(turns, finish);
  const heightAt = typeof height === "function" ? height : profile(height);
  return { points, landmarks, heightAt, widthAt: profile(width), width: width[0][1] };
}
function suzuka() {
  const { points, landmarks } = trace([
    [508.78513],
    [145, 65.65369, 1, "First Curve"],
    [60, 119.34631, 2, "Second Curve"],
    [230.42549],
    [86, -52.6997, 3, "S Curves I"],
    [43.12618],
    [91, 66.88265, 4, "S Curves II"],
    [34.41342],
    [86, -75.88286, 5, "S Curves III"],
    [63.03568],
    [78, 113.69991, 6, "Reverse Bank"],
    [43.88549],
    [162, -157, 7, "Dunlop"],
    [163.90827],
    [44, 45, 8, "Degner I"],
    [113.10136],
    [38, 84, 9, "Degner II"],
    [283.18497],
    [115, 37, 10, "Hairpin Approach"],
    [70.19682],
    [23, -173, 11, "Hairpin"],
    [65.2358],
    [200, 124, 12, "200R"],
    [99.57983],
    [85, -73, 13, "Spoon I"],
    [112.2552],
    [61, -150, 14, "Spoon II"],
    [765.42934],
    [85, -42, 15, "130R"],
    [340, -14],
    [299.30915],
    [31, 68, 16, "Casio Triangle I"],
    [28.1968],
    [31, -61, 17, "Casio Triangle II"],
    [51.99322],
    [115, 75, 18, "Last Curve"],
    [341.35519]
  ]);
  landmarks[14].exit += 340 * 14 * Math.PI / 180;
  const heightAt = gradedProfile([
    [0, 0, -0.028],
    [420, -9.4, -0.021],
    [landmarks[0].exit, -12.4, 0],
    [870, -9, 0.016],
    [1070, -6, 0.021],
    [1350, 1.6, 0.038],
    [1530, 9.1, 0],
    [1658, 7.1, 0],
    [1840, 13.8, 0.049],
    [2045, 21.8, 0],
    [2320, 18.9, -0.011],
    [2500, 14.1, -0.013],
    [2610, 13.3, 0],
    [2740, 15.6, 0.029],
    [landmarks[10].distance, 25.4, 8e-3],
    [3090, 26.3, 0],
    [3320, 21.6, 0],
    [3600, 26.1, 4e-3],
    [landmarks[13].exit + 35, 28, 0],
    [4300, 20, 0],
    [4500, 21.6, 0.011],
    [4691, 23.1, 3e-3],
    [4910, 23.2, 3e-3],
    [5120, 25, 0],
    [5350, 17.4, -0.052],
    [5510, 8.6, -0.035],
    [5807, 0, -0.028]
  ]);
  const widthAt = profile([[0, 8], [0.109, 6.32], [0.31, 5.52], [0.393, 5], [0.546, 6], [0.714, 5.73], [0.889, 6.54], [0.94, 5.88], [1, 8]]);
  const bankAt = (fraction, curve = 0) => {
    const distance = Math.abs(fraction * 5807 - landmarks[5].distance);
    if (distance <= 42) return 0;
    if (distance < 79) return (1 - Math.cos((distance - 42) * Math.PI / 37)) * 0.8 * curve;
  };
  return { points, landmarks, width: 6, widthAt, heightAt, bankAt, sectors: [0, 1658, 2594, 4724, 5807] };
}
function shanghai() {
  const { points, landmarks } = trace([
    [427.29597],
    [188, 63.02921, 1, "\u87BA\u65CB\u5F2F\u5165\u53E3"],
    [85, 91.94572],
    [44, 115.02507, 2, "\u87BA\u65CB\u5F2F\u5185\u5708"],
    [29.6694],
    [36, -134.81609, 3, "\u56DE\u5934\u5F2F"],
    [73, -54.18391, 4, "\u51FA\u5F2F"],
    [89.11471],
    [260, -12, 5, "\u7F13\u5DE6\u5F2F"],
    [109.38678],
    [33, 153, 6, "\u53D1\u5939\u5F2F"],
    [244.86921],
    [145, -154, 7, "\u9AD8\u901F\u5DE6\u5F2F"],
    [107.47136],
    [96, 152, 8, "\u9AD8\u901F\u53F3\u5F2F"],
    [124.36129],
    [77, -76.18116, 9, "\u53CC\u5DE6\u5F2F\u5165\u53E3"],
    [23.59476],
    [104, -74.81884, 10, "\u53CC\u5DE6\u5F2F\u51FA\u53E3"],
    [125.42318],
    [36, -83, 11, "\u6162\u901F\u5DE6\u5F2F"],
    [33.28857],
    [41, 72, 12, "\u4E0A\u5761\u53F3\u5F2F"],
    [78, 117, 13, "\u5927\u76F4\u9053\u5165\u53E3"],
    [141, 74],
    [1170],
    [30, 137, 14, "\u672B\u6BB5\u53D1\u5939"],
    [74.18508],
    [198, 17, 15, "\u7F13\u53F3\u5F2F"],
    [199.0374],
    [95, -43, 16, "\u7EC8\u70B9\u5F2F"],
    [436]
  ]);
  landmarks[0].exit = landmarks[1].entry;
  landmarks[12].exit = landmarks[13].entry - 1170;
  for (const point of points) point.set(-point.z, 0, point.x);
  easeBends(points, landmarks[10].entry - 40, landmarks[12].exit + 45);
  easeBends(points, landmarks[0].entry - 45, landmarks[3].exit + 45);
  const heightAt = gradedProfile([
    [0, 0, 2e-3],
    [410, 1.26, 4e-3],
    [620, 2.59, 7e-3],
    [landmarks[1].distance, 3.5, 0],
    [960, 1.36, -0.021],
    [1220, -1.6, 0],
    [1470, -0.79, 5e-3],
    [1840, 0.96, 6e-3],
    [2250, 2.4, 0],
    [2490, 1.32, -0.01],
    [2820, -2.8, 0],
    [2980, -1.02, 0.016],
    [3240, 1.3, 0],
    [3540, -0.16, -8e-3],
    [3990, -3.9, 0],
    [4320, -2.6, 6e-3],
    [4700, 0.43, 8e-3],
    [4960, 1.7, 0],
    [5280, 0.09, -3e-3],
    [5360, -0.08, 0],
    [5451, 0, 2e-3]
  ]);
  const widthAt = profile([[0, 7.5], [0.12, 7.3], [0.43, 6.5], [0.57, 7.3], [0.81, 6.6], [0.915, 8], [1, 7.5]]);
  return { points, landmarks, width: 7, widthAt, heightAt };
}
function monteCarlo() {
  const heightAt = gradedProfile([
    [0, 0, 8e-3],
    [155, 0.74, 2e-3],
    [290, 1.2, 0.018],
    [395, 7.8, 0.086],
    [660, 29.9, 0.073],
    [825, 37.7, 0.03],
    [1004, 39.9, 0],
    [1120, 34.2, -0.082],
    [1240, 23.4, -0.071],
    [1360, 15.2, -0.06],
    [1490, 7.1, -0.044],
    [1570, 5.4, 0],
    [1750, 8.1, 0],
    [1940, 4.7, -0.03],
    [2110, 0.21, -9e-3],
    [2300, -0.8, -3e-3],
    [2510, -1.2, 0],
    [2640, -0.78, 0],
    [2940, -2.1, 0],
    [3090, -1.52, 5e-3],
    [3337, 0, 8e-3]
  ]);
  return circuit(
    [
      [285.4211, 25, 53.16942, "Sainte D\xE9vote"],
      [356.78617, 235, -16.03009, "Beau Rivage"],
      [111.82432, 73, -64.86446, "Massenet"],
      [45.86288, 55, 73.96224, "Casino"],
      [135.12967, 24, 104.82908, "Mirabeau Haute"],
      [88.72417, 16, -164.32553, "Grand Hotel"],
      [46.17515, 23, 106.11333, "Mirabeau Bas"],
      [37.25058, 25, 95.60662, "Portier"],
      [78.75355, 252, 48.60271, "Tunnel"],
      [228.3895, 17, -36.25059, "Nouvelle Chicane I"],
      [7.02205, 20, 37.87257, "Nouvelle Chicane II"],
      [245.71309, 66, -72.23053, "Tabac"],
      [94.069, 57, 52.31093, "Louis Chiron I"],
      [67.10232, 66, -61.68661, "Louis Chiron II"],
      [71.46673, 26, 56.8824, "Piscine I"],
      [14.09308, 29, -61.85951, "Piscine II"],
      [130.56069, 19, 114.65061, "La Rascasse"],
      [74.05863, 29, 65.02662, "Antony Nogh\xE8s"],
      [54.24122, 69, 28.22081, "Boulevard Albert"]
    ],
    141.57051,
    heightAt,
    [[0, 6.25], [0.098, 5.95], [0.234, 5.2], [0.314, 4.5], [0.367, 4.74], [0.4, 5.24], [0.448, 4.7], [0.51, 5.35], [0.582, 5.64], [0.619, 5.13], [0.685, 4.58], [0.728, 5.15], [0.812, 5.31], [0.899, 4.51], [0.944, 5.42], [1, 6.25]]
  );
}
function silverstone() {
  const course = circuit(
    [
      [217.62409, 171, 61.24293, "Abbey"],
      [34.52807, 193, -41.23758, "Farm"],
      [127.82336, 48, 108.2541, "Village"],
      [70.11653, 32, -133.77329, "The Loop"],
      [94.11969, 178, -37.50509, "Aintree"],
      [547.22863, 62, -77.40939, "Brooklands"],
      [91.09942, 108, 119.6388, "Luffield"],
      [108.0684, 256, 101.20715, "Woodcote"],
      [450.59777, 134, 77.16171, "Copse"],
      [316.4721, 242, -28.83218, "Maggotts I"],
      [35.56337, 133, 52.26276, "Maggotts II"],
      [47.40397, 117, -55.07762, "Becketts I"],
      [37.50777, 91, 76.21437, "Becketts II"],
      [81.39064, 134, -42.63396, "Chapel"],
      [541.57775, 125, 90.44978, "Stowe"],
      [152.65763, 42, -67.21322, "Vale"],
      [50.33321, 51, 84.97273, "Club I"],
      [37.67939, 152, 72.27799, "Club II"]
    ],
    213.35561,
    gradedProfile([
      [0, 0, 6e-3],
      [330, 1.65, 3e-3],
      [690, 2.1, 0],
      [1140, -0.3, -4e-3],
      [1820, -2.1, 0],
      [2220, -1.4, 2e-3],
      [2660, 0.27, 5e-3],
      [3120, 1.8, 2e-3],
      [3550, 2.14, 1e-3],
      [3890, 2.4, 0],
      [4180, 0.3, -7e-3],
      [4350, -0.6, 0],
      [4720, 3.2, 0.014],
      [4995, 6.7, 0],
      [5100, 5.4, -0.026],
      [5250, -1.3, -0.043],
      [5380, -4.6, 0],
      [5520, -3.7, 0.012],
      [5710, -1.4, 0.011],
      [5891, 0, 6e-3]
    ]),
    [[0, 7.5], [0.117, 6.9], [0.182, 6.1], [0.272, 6.54], [0.339, 7.26], [0.429, 6.12], [0.534, 6.73], [0.645, 6.55], [0.697, 6.18], [0.821, 6.36], [0.91, 7.14], [1, 7.5]]
  );
  easeBends(course.points, course.landmarks[9].entry - 45, course.landmarks[13].exit + 45);
  return course;
}
function gradedProfile(keys) {
  const length = keys.at(-1)[0];
  return (fraction) => {
    const station = (fraction - Math.floor(fraction)) * length;
    const upper = keys.findIndex(([distance]) => distance > station);
    const [start, height, grade] = keys[upper - 1], [end, target, exitGrade] = keys[upper];
    const span = end - start, phase = (station - start) / span;
    const rise = target - height;
    return height + phase * (span * grade + phase * (3 * rise - span * (2 * grade + exitGrade) + phase * (span * (grade + exitGrade) - 2 * rise)));
  };
}
function spielberg() {
  const heightAt = gradedProfile([
    [0, 0, 0.04],
    [358, 18, 0.02],
    [620, 18, -0.01],
    [820, 18.4, 0.015],
    [1010, 26, 0.07],
    [1140, 36, 0.08],
    [1260, 48, 0.12],
    [1290, 51.6, 0.12],
    [1390, 58, 0.035],
    [1469, 59.74, 0.012],
    [1500, 59.94, 0],
    [1620, 56.34, -0.06],
    [1800, 43.74, -0.08],
    [2010, 28, -0.068],
    [2200, 17.5, -0.04],
    [2420, 10, -0.028],
    [2660, 4.3, -0.014],
    [2740, 3.8, 0],
    [3e3, 9.6, 0.033],
    [3270, 19.9, 0.024],
    [3410, 22.1, 0],
    [3630, 18.2, -0.033],
    [3760, 11.5, -0.077],
    [3850, 3.94, -0.093],
    [3880, 1.15, -0.093],
    [3940, -1.8, -0.025],
    [4140, -3.56, 0],
    [4318, 0, 0.04]
  ]);
  return circuit(
    [
      [332.1412, 40, 72.5627, "Niki Lauda"],
      [532.0542, 466, -19.8488, "Kink"],
      [367.1473, 22, 136.7232, "Remus"],
      [651.216, 57, 124.9607, "Schlossgold"],
      [84.0216, 301, 24.554, "Rauch Approach"],
      [100.717, 100, -94.6582, "Rauch"],
      [153.8395, 96, -94.4068, "W\xFCrth"],
      [97.1751, 195, 48.0317, "Kink"],
      [313.784, 115, 70.3726, "Rindt"],
      [127.8337, 53, 91.7088, "Graz"]
    ],
    327.2308,
    heightAt,
    [[0, 6.65], [0.082, 7.25], [0.225, 6.43], [0.342, 7.35], [0.455, 6.37], [0.501, 7.1], [0.66, 6.15], [0.742, 6.53], [0.85, 6.68], [0.928, 6.17], [1, 6.65]]
  );
}
function austin() {
  const heightAt = gradedProfile([
    [0, 0, 0.021],
    [86, 4.3, 0.084],
    [180, 15.7, 0.139],
    [230, 22.5, 0.119],
    [289, 26.7, 0],
    [420, 20.4, -0.08],
    [650, 3.6, -0.034],
    [795, 1.1, 0],
    [1040, 3.3, 0.013],
    [1350, 8.5, 0.021],
    [1710, 15.4, 0.019],
    [1970, 18.6, 0],
    [2260, 11.2, -0.032],
    [2500, 5, 0],
    [2820, 7.1, 3e-3],
    [3300, 4.2, -0.012],
    [3730, -0.1, -4e-3],
    [4110, -1.3, 0],
    [4570, 0.45, 0],
    [4860, -2.2, -9e-3],
    [5030, -4.2, 0],
    [5260, -2.9, 5e-3],
    [5430, -1.3, 0.011],
    [5514, 0, 0.021]
  ]);
  return circuit(
    [
      [254.1211, 29, -137.7063, "Big Red"],
      [128.2801, 158, 66.6401, "Downhill"],
      [108.2404, 154, -43.041, "Esses I"],
      [32.2371, 117, 58.4161, "Esses II"],
      [38.091, 104, -67.9711, "Esses III"],
      [44.4901, 89, 66.5404, "Esses IV"],
      [52.1814, 82, -61.5935, "Esses V"],
      [37.3318, 97, 43.7559, "Climb"],
      [43.2222, 112, -35.6133, "Crest"],
      [215.4531, 275, -29.7599, "Blind Left"],
      [431.6889, 32, -131.7097, "Hairpin"],
      [1075.107, 47, -104.4481, "Stadium"],
      [135.5295, 39, 96.3108, "Infield I"],
      [25.036, 52, 43.6198, "Infield II"],
      [118.517, 26, -142.4675, "Infield III"],
      [59.9226, 108, 74.67, "Tower I"],
      [5.9999, 91, 66.1633, "Tower II"],
      [11.0221, 108, 60.504, "Tower III"],
      [168.7131, 93, -82.8633, "Fast Left"],
      [227.6851, 54, -99.4467, "Final Corner"]
    ],
    294.1293,
    heightAt,
    [[0, 7.2], [0.052, 8.91], [0.099, 6.42], [0.25, 6.24], [0.38, 6.8], [0.456, 8.4], [0.584, 6.6], [0.664, 7.9], [0.754, 6.55], [0.799, 7.3], [0.908, 6.56], [1, 7.2]]
  );
}
function interlagos() {
  const heightAt = gradedProfile([
    [0, 0, 0.019],
    [166, 2.1, 0],
    [242, -0.9, -0.078],
    [352, -11.4, -0.084],
    [522, -21.3, -0.035],
    [740, -26.3, -0.021],
    [980, -32.1, -0.029],
    [1190, -38.6, -0.024],
    [1346, -40.9, 0],
    [1500, -37.2, 0.049],
    [1730, -22.4, 0.064],
    [1910, -15.4, 0],
    [2110, -19.6, -0.034],
    [2300, -24.8, 0],
    [2550, -19.2, 0],
    [2800, -27.4, -0.05],
    [3040, -33.6, 0],
    [3170, -30.1, 0.048],
    [3510, -16.2, 0.026],
    [3850, -7.8, 0.015],
    [4060, -4, 0.013],
    [4309, 0, 0.019]
  ]);
  return circuit(
    [
      [233.0054, 36, -85.8663, "S do Senna I"],
      [27.9683, 52, 70.135, "S do Senna II"],
      [29.7731, 146, -102.534, "Curva do Sol"],
      [403.2656, 67, -118.8586, "Descida do Lago"],
      [57.9026, 341, -18.333, "Lago"],
      [309.1558, 111, 63.836, "Ferradura I"],
      [24.4796, 103, 39.6477, "Ferradura II"],
      [87.715, 32, 130.4103, "Laranjinha"],
      [103.7237, 42, -173.7213, "Pinheirinho"],
      [109.9286, 28, 116.8845, "Bico de Pato"],
      [100.7242, 130, -73.6239, "Mergulho"],
      [222.6847, 53, -84.7256, "Jun\xE7\xE3o"],
      [98.9202, 190, -43.7691, "Subida dos Boxes"],
      [162.5253, 344, -58.9689, "Arquibancadas"],
      [120.2719, 410, -20.5126, "Caf\xE9"]
    ],
    246.3377,
    heightAt,
    [[0, 7.01], [0.058, 7.8], [0.128, 6.73], [0.261, 6.54], [0.335, 6.21], [0.481, 6.1], [0.557, 6.75], [0.656, 6.4], [0.799, 6.16], [0.936, 6.4], [1, 7.01]]
  );
}
function sakhir() {
  const heightAt = gradedProfile([
    [0, 0, -3e-3],
    [310, -1.1, -4e-3],
    [494, -1.9, 0],
    [650, -0.3, 0.019],
    [940, 5.8, 0.022],
    [1220, 13.3, 0.022],
    [1364, 15, 0],
    [1590, 12.8, -0.02],
    [1850, 7.7, -0.014],
    [2160, 3.5, -0.01],
    [2350, 2.4, -7e-3],
    [2690, -0.8, 0],
    [2960, 1.2, 0.016],
    [3300, 7.6, 0.024],
    [3580, 11.4, 0],
    [4e3, 9.3, -0.013],
    [4420, 1.2, -0.019],
    [4630, -0.5, 0],
    [5020, 0.48, 0],
    [5412, 0, -3e-3]
  ]);
  return circuit(
    [
      [470.7391, 23, 115.1683, "Michael Schumacher"],
      [74.7797, 63, -56.0152, "Esses I"],
      [49.2475, 157, 21.088, "Esses II"],
      [534.2861, 56, 136.9425, "Hilltop"],
      [244.8689, 141, -41.4859, "Sakhir I"],
      [46.8791, 92, 69.1898, "Sakhir II"],
      [49.5768, 108, -56.0122, "Sakhir III"],
      [113.4996, 30, 146.8079, "Hairpin"],
      [158.9164, 120, -34.7771, "Double Left I"],
      [66.5979, 37, -138.1402, "Double Left II"],
      [488.7415, 71, -89.8932, "Uphill"],
      [188.5966, 133, 84.1311, "Crest"],
      [98.6148, 72, 103.2024, "Back Straight"],
      [692.7983, 63, 83.0135, "Final Corner I"],
      [17.2287, 169, 16.7802, "Final Corner II"]
    ],
    682.3431,
    heightAt,
    [[0, 7.85], [0.093, 8.7], [0.147, 7.2], [0.25, 8.2], [0.341, 6.7], [0.46, 7.4], [0.587, 6.6], [0.686, 7.1], [0.808, 7.3], [0.863, 7.9], [1, 7.85]]
  );
}
function baku() {
  const heightAt = gradedProfile([
    [0, 0, 0],
    [770, 0.3, 1e-3],
    [1490, 2.1, 0],
    [2e3, 1.4, 0],
    [2320, 2.2, 7e-3],
    [2450, 5.1, 0.043],
    [2540, 10.8, 0.069],
    [2660, 17.6, 0.051],
    [2770, 22.1, 0.029],
    [2960, 26.8, 0],
    [3140, 24.5, -0.024],
    [3390, 15.8, -0.042],
    [3580, 7.4, -0.041],
    [3720, 2.2, -0.031],
    [3870, 0, 0],
    [4480, 1.2, 0],
    [5300, 0, 0],
    [6003, 0, 0]
  ]);
  return circuit(
    [
      [141.17135, 28, -91.70562, "Azadl\u0131q"],
      [300.95004, 24, -88.29438, "Government House"],
      [1034.28048, 26, -90.40029, "Boulevard"],
      [77.51984, 22, 88.10098, "Park"],
      [198.06821, 25, -71.57391, "Chicane I"],
      [34.40196, 28, 67.8827, "Chicane II"],
      [280.50211, 22, 99.62459, "Old Town"],
      [142.86487, 15, -84.18477, "Castle Gate"],
      [12.0012, 26, 36.96983, "Castle I"],
      [39.34134, 37, -30.86007, "Castle II"],
      [73.72497, 21, 61.21182, "Castle III"],
      [29.28241, 27, -64.6501, "Palace"],
      [156.59173, 250, -30.27943, "Crest"],
      [122.74075, 235, -17.18737, "Descent"],
      [246.22301, 32, -90.77609, "Downhill"],
      [238.48147, 46, -63.01107, "Seafront"],
      [164.78465, 528, 10.79473, "Promenade"],
      [144.1906, 350, 23.97827, "Maiden Tower"],
      [54.35877, 325, -38.26816, "Coast"],
      [201.80844, 787, 12.62835, "Neft\xE7il\u0259r"]
    ],
    998.37655,
    heightAt,
    [[0, 6.6], [0.082, 6.3], [0.264, 6.1], [0.31, 5.7], [0.386, 5.6], [0.401, 5.2], [0.415, 3.8], [0.423, 3.8], [0.448, 4.2], [0.474, 5.8], [0.581, 5.1], [0.625, 5.8], [0.71, 6.7], [1, 6.6]]
  );
}
function montreal() {
  const { points, landmarks } = trace([
    [111.89391],
    [216, 21.01138],
    [37.85088],
    [40, -75.83053, 1, "Senna I"],
    [24.17345],
    [39, 182.0001, 2, "Senna II"],
    [170.96687],
    [57, 65.09181, 3, "Chicane I"],
    [42.97702],
    [65, -55.50188, 4, "Chicane II"],
    [49.39262],
    [127, 71.92402, 5, "Parc Jean-Drapeau"],
    [264.92429],
    [33, -89.68787, 6, "Ad\xE9la\xEFde I"],
    [42.71034],
    [76, 65.07117, 7, "Ad\xE9la\xEFde II"],
    [493.51775],
    [63, 50.87788, 8, "Pont de la Concorde I"],
    [42.19026],
    [83, -46.77541, 9, "Pont de la Concorde II"],
    [552.04052],
    [21, 170.54882, 10, "\xC9pingle"],
    [78.14896],
    [240, -15.91945, 11, "Casino I"],
    [134.84845],
    [336, 19.44468, 12, "Casino II"],
    [856.9034],
    [64, 44.58873, 13, "Chicane"],
    [32.35729],
    [68, -46.84344, 14, "Mur des Champions"],
    [272.62807]
  ]);
  easeBends(points, landmarks[12].entry - 45, landmarks[13].exit + 45);
  easeBends(points, landmarks[7].entry - 45, landmarks[8].exit + 45);
  easeBends(points, landmarks[2].entry - 45, landmarks[3].exit + 45);
  const heightAt = gradedProfile([
    [0, 0, -1e-3],
    [260, -0.42, -2e-3],
    [536, -1.1, 0],
    [710, -0.37, 7e-3],
    [1055, 2.5, 0],
    [1340, 1.48, -6e-3],
    [1610, -1, -9e-3],
    [1748, -1.9, 0],
    [1950, 0.61, 0.018],
    [2140, 3.3, 0],
    [2270, 1.14, -0.022],
    [2380, -0.8, 0],
    [2630, -0.18, 3e-3],
    [3e3, 1.5, 0],
    [3350, 0.21, -6e-3],
    [3524, -1.1, 0],
    [3750, 0.18, 9e-3],
    [4010, 2.3, 0],
    [4200, 0.48, -6e-3],
    [4361, 0, -1e-3]
  ]);
  const widthAt = profile([[0, 7.8], [0.067, 7.3], [0.104, 6.6], [0.16, 5.33], [0.297, 5.74], [0.44, 5.81], [0.561, 5.64], [0.61, 7.23], [0.66, 5.8], [0.826, 6.31], [0.894, 6.94], [0.93, 5.53], [1, 7.8]]);
  return { points, landmarks, width: 6.1, widthAt, heightAt };
}
function budapest() {
  const heightAt = gradedProfile([
    [0, 0, 0],
    [265, -3.7, -0.031],
    [482, -13.1, -0.046],
    [760, -26.6, -0.045],
    [915, -32.4, -0.026],
    [1084, -34.7, 0],
    [1240, -31.1, 0.045],
    [1480, -19.2, 0.029],
    [1660, -16.1, 5e-3],
    [1970, -15.2, 2e-3],
    [2260, -14.2, 4e-3],
    [2650, -12.6, 3e-3],
    [2970, -11.8, 3e-3],
    [3370, -9.7, 0.012],
    [3690, -4.7, 0.014],
    [3950, -1.7, 7e-3],
    [4381, 0, 0]
  ]);
  return circuit(
    [
      [449.55525, 28, 152.67567, "Hairpin"],
      [284.42462, 57, -120.93988, "Descent"],
      [74.61881, 133, 66.43353, "Valley"],
      [264.5871, 109, -63.22768, "Blind Crest"],
      [155.04366, 83, 156.41609, "Long Right"],
      [146.99152, 36, 79.19494, "Chicane I"],
      [28.14493, 39, -74.1905, "Chicane II"],
      [94.75288, 68, -67.65858, "Esses I"],
      [47.49225, 65, 89.76865, "Esses II"],
      [141.056, 297, -25.08509, "Kink"],
      [117.46405, 109, 84.54892, "Sweeper"],
      [350.87603, 49, 84.82491, "Stadium"],
      [114.51317, 62, -157.64523, "Long Left"],
      [89.04216, 73, 154.88424, "Final Corner"]
    ],
    312.68207,
    heightAt,
    [[0, 7.6], [0.108, 8.2], [0.177, 6.3], [0.221, 6.74], [0.336, 6], [0.394, 6.25], [0.467, 6.66], [0.537, 6.07], [0.661, 6.17], [0.73, 6.3], [0.79, 7.2], [0.84, 6.17], [0.914, 6.4], [1, 7.6]]
  );
}
function catalunya() {
  const heightAt = gradedProfile([
    [0, 0, -0.021],
    [410, -9.4, -0.025],
    [660, -14.2, 0],
    [910, -10.7, 0.024],
    [1140, -3.1, 0.032],
    [1440, 2.4, 0],
    [1700, 1.9, -0.012],
    [1860, -1.8, -0.03],
    [2020, -4.7, 0],
    [2230, -2.4, 0.019],
    [2520, 4.7, 0.031],
    [2780, 9.2, 0],
    [3130, 5.6, 0],
    [3390, 7.9, 0.022],
    [3620, 14.1, 0.016],
    [3800, 15.4, 0],
    [4010, 12.5, -0.019],
    [4270, 7.8, -0.017],
    [4655, 0, -0.021]
  ]);
  return circuit(
    [
      [624.883, 64, 63.6399, "Elf"],
      [49.21233, 94, -48.69221, "Renault Approach"],
      [33.84881, 184, 120.26812, "Renault"],
      [165.94422, 81, 165.94784, "Repsol"],
      [144.10391, 37, -124.96233, "Seat"],
      [75.32608, 420, -14.09342, "Kink"],
      [126.4831, 64, -70.96626, "W\xFCrth I"],
      [31.58005, 148, 60.90359, "W\xFCrth II"],
      [188.85165, 123, 100.5889, "Campsa"],
      [479.50465, 31, -148.97868, "La Caixa"],
      [67.82906, 137, -31.86418, "Kink"],
      [56.83725, 67, 143.86468, "Banc Sabadell"],
      [83.69686, 57, 81.89591, "Europcar"],
      [77.71121, 30, -76.45117, "Chicane I"],
      [20.87201, 39, 74.13352, "Chicane II"],
      [45.89204, 121, 64.76579, "Catalunya"]
    ],
    340.31669,
    heightAt,
    [[0, 7.43], [0.142, 7.1], [0.243, 6.2], [0.323, 6.8], [0.394, 6.95], [0.471, 6.15], [0.556, 6.27], [0.628, 6.4], [0.71, 7.4], [0.795, 6.45], [0.877, 6.1], [0.92, 6.35], [1, 7.43]]
  );
}
function sepang() {
  const heightAt = gradedProfile([
    [0, 0, -0.016],
    [365, -4.2, -0.01],
    [565, -7.1, -0.018],
    [873, -10.6, 0],
    [1080, -7.3, 0.032],
    [1270, 0.6, 0.043],
    [1410, 4.2, 0],
    [1680, -0.7, -0.029],
    [1850, -4.8, 0],
    [2050, -0.9, 0.031],
    [2310, 6.4, 0],
    [2530, 2.1, -0.029],
    [2840, -5.2, 0],
    [3050, -0.5, 0.04],
    [3270, 8.8, 0.032],
    [3372, 11.4, 0],
    [3600, 8.1, -0.019],
    [3900, 5.1, -7e-3],
    [4340, 1.9, 0],
    [4870, 4.5, 9e-3],
    [5170, 7.2, 0],
    [5340, 4.8, -0.023],
    [5543, 0, -0.016]
  ]);
  return circuit(
    [
      [357.70174, 39, 193, "Pangkor"],
      [30.19204, 32, -128, "Langkawi"],
      [105.98362, 210, 96.01922, "Curva Grande"],
      [294.07682, 66, 101.86978, "Hilltop"],
      [219.61024, 150, -91.63052, "Esses I"],
      [41.05845, 118, 83.85495, "Esses II"],
      [166.72882, 125, 66.4299, "Double Right I"],
      [39.59548, 113, 48.77072, "Double Right II"],
      [242.5664, 34, -97.88347, "Hairpin"],
      [117.25892, 227, 76.89125, "Climb"],
      [52.13768, 81, 69.17901, "Summit"],
      [216.38055, 133, -62.46238, "Sweeper"],
      [78.59407, 194, 35.68057, "Compound I"],
      [74.59105, 67, 148.28096, "Compound II"],
      [900.90637, 42, -180, "Final Hairpin"]
    ],
    248.11536,
    heightAt,
    [[0, 9.3], [0.076, 11], [0.12, 8.1], [0.248, 9.15], [0.34, 8], [0.442, 8.25], [0.512, 10.01], [0.615, 8.2], [0.74, 8.18], [0.81, 8.35], [0.938, 10.44], [1, 9.3]]
  );
}
function yasMarina() {
  const { points, landmarks } = traceTurns([
    [243.17777, 61, -73.55427, "North"],
    [131.24136, 181, 58.98003, "Climb"],
    [68.95617, 148, -55.7734, "Crest"],
    [48.19524, 252, 26.91856, "Downhill"],
    [262.43521, 32, -133.40143, "Hairpin"],
    [817.08904, 36, -68.3968, "Chicane I"],
    [35.83528, 37, 84.26422, "Chicane II"],
    [81.53552, 255, 18.0352, "Kink"],
    [688.35764, 90, -162.24318, "Marsa"],
    [193.40068, 219, -35.07773, "Marina I"],
    [62.71652, 187, 56.68923, "Marina II"],
    [122.22614, 127, 74.80969, "Marina III"],
    [113.07526, 45, -87.31606, "Hotel I"],
    [105.68502, 52, -58.77048, "Hotel II"],
    [94.76927, 39, 71.12713, "Pit Entry"],
    [151.35952, 49, -76.29071, "Final Corner"]
  ], 306.34503);
  const heightAt = gradedProfile([
    [0, 0, 1e-3],
    [260, 0.42, 2e-3],
    [430, 1.4, 0.014],
    [566, 5.16, 0.035],
    [695, 8.83, 0.017],
    [landmarks[2].distance, 9.6, 0],
    [908, 7.92, -0.023],
    [1100, 2.21, -0.025],
    [1290, -0.92, -6e-3],
    [1340, -1.1, 0],
    [1830, -0.45, 1e-3],
    [2290, 0.21, 2e-3],
    [2580, 0.8, 0],
    [3100, -0.09, -2e-3],
    [3470, -0.7, 0],
    [3820, 0.12, 4e-3],
    [4230, 1.65, 0],
    [4490, 0.76, -4e-3],
    [4830, -0.5, 0],
    [5281, 0, 1e-3]
  ]);
  const widthAt = profile([[0, 7.66], [0.058, 7.22], [0.154, 6.18], [0.247, 9.06], [0.368, 7.11], [0.413, 7.56], [0.46, 6.95], [0.613, 8.71], [0.71, 6.54], [0.823, 6.1], [0.89, 6.68], [0.945, 7.42], [1, 7.66]]);
  easeBends(points, landmarks[1].entry - 45, landmarks[3].exit + 45);
  return { points, landmarks, width: 7.66, widthAt, heightAt };
}
function melbourne() {
  const course = circuit(
    [
      [307.28962, 91, 62.09507, "Jones"],
      [48.18444, 149, -49.47947, "Brabham"],
      [384.34366, 36, 116.74666, "Sports Centre"],
      [85.04835, 75, -82.02979, "Lakeside"],
      [133.13072, 187, 81.42222, "Whiteford"],
      [231.50613, 88, 75.13883, "Albert Road"],
      [18.81902, 227, -38.83682, "Lake I"],
      [139.73408, 654, 46.43211, "Lake II"],
      [357.76442, 142, -52.23949, "Esses I"],
      [47.72867, 173, 73.04407, "Esses II"],
      [346.6961, 65, 91.88904, "Ascari"],
      [231.44849, 214, 48.19479, "Stewart"],
      [240.9913, 33, -119.05002, "Prost"],
      [69.03227, 102, 106.67281, "Final Corner"]
    ],
    270.50083,
    gradedProfile([
      [0, 0, 0],
      [350, 0.27, 1e-3],
      [690, 1.15, 3e-3],
      [970, 1.7, 0],
      [1430, 1.05, -2e-3],
      [1780, 0.5, 0],
      [2110, 0.91, 2e-3],
      [2530, 1.9, 0],
      [2820, 1.42, -3e-3],
      [3070, 0.65, 0],
      [3510, 1.81, 4e-3],
      [3810, 2.6, 0],
      [4190, 1.98, -3e-3],
      [4530, 1.15, -2e-3],
      [4960, 0.37, -2e-3],
      [5278, 0, 0]
    ]),
    [[0, 7.3], [0.063, 7.65], [0.177, 6.57], [0.231, 6.16], [0.369, 6.9], [0.611, 6.4], [0.69, 6.32], [0.75, 7.51], [0.841, 6.33], [0.892, 6.57], [1, 7.3]]
  );
  easeBends(course.points, course.landmarks[8].entry - 45, course.landmarks[9].exit + 45);
  easeBends(course.points, course.landmarks[0].entry - 45, course.landmarks[1].exit + 45);
  return course;
}
function marinaBay() {
  return circuit(
    [
      [236.1633, 56, -66.58699, "Sheares I"],
      [24.57955, 68, 57.14826, "Sheares II"],
      [70.52555, 36, -156.85, "Sheares III"],
      [138.93415, 209, 30.67876, "Flyover"],
      [112.43644, 65, 84.56788, "Raffles"],
      [185.0964, 604, 10.65989, "Boulevard"],
      [291.39466, 37, -99.24205, "Memorial"],
      [270.54397, 38, 82.33188, "Stamford"],
      [146.52588, 48, -100.36487, "Connaught"],
      [262.77861, 64, -48.15333, "Singapore Sling"],
      [71.11393, 43, 71.81009, "Victoria"],
      [29.41754, 66, -59.70008, "Anderson Bridge"],
      [149.58453, 23, -136.02511, "Hairpin"],
      [167.76585, 54, 85.47753, "Esplanade"],
      [308.28566, 216, -28.29688, "Bay"],
      [122.08995, 54, 91.60008, "Chicane I"],
      [52.6458, 48, -87.44314, "Chicane II"],
      [450.61309, 108, -48.97298, "Bayfront I"],
      [31.74089, 154, -42.63892, "Bayfront II"]
    ],
    266.51517,
    [[0, 0], [0.15, 0.75], [0.26, -1.1], [0.31, 2.7], [0.375, -1.6], [0.51, -0.25], [0.57, 3.7], [0.63, -0.6], [0.813, 0.7], [1, 0]],
    [[0, 7.1], [0.11, 6.55], [0.21, 6.1], [0.335, 6.8], [0.391, 5.64], [0.478, 5.81], [0.562, 4.62], [0.603, 6.1], [0.705, 6.7], [0.831, 5.88], [0.928, 6.28], [1, 7.1]]
  );
}
function rodriguez() {
  const course = circuit(
    [
      [811.78695, 46, 103.44602, "Chicane I"],
      [42.33493, 29, -84.94343, "Chicane II"],
      [31.03423, 40, 98.79607, "Chicane III"],
      [648.90898, 32, -95.84154, "Stadium Approach I"],
      [37.04697, 40, 76.42883, "Stadium Approach II"],
      [53.47978, 30, 147.21571, "Hairpin"],
      [180.41675, 94, -55.78699, "Esses I"],
      [53.17186, 98, 58.6145, "Esses II"],
      [36.50973, 103, -71.25873, "Esses III"],
      [55.20998, 105, 64.53597, "Esses IV"],
      [65.67088, 142, -41.67162, "Esses V"],
      [357.51949, 44, 101.34496, "Foro Sol I"],
      [82.47454, 20, -186.05449, "Foro Sol II"],
      [47.50831, 27, 71.44377, "Foro Sol III"],
      [22.20801, 39, 41.22401, "Foro Sol IV"],
      [63.6542, 46, 81.30148, "Stadium Exit"],
      [11.0238, 94, 51.20546, "Peraltada"]
    ],
    429.84665,
    gradedProfile([
      [0, 0, -1e-3],
      [340, -0.63, -2e-3],
      [650, -1.2, 0],
      [960, -0.57, 3e-3],
      [1110, -0.1, 3e-3],
      [1590, 1.6, 0],
      [1880, 0.85, -4e-3],
      [2126, 0.2, 0],
      [2360, 0.86, 4e-3],
      [2580, 1.3, 0],
      [2890, 0.64, -3e-3],
      [3210, -0.37, -3e-3],
      [3400, -0.7, 0],
      [3760, 0.45, 0],
      [4304, 0, -1e-3]
    ]),
    [[0, 7.8], [0.196, 8.6], [0.234, 6.41], [0.33, 7.11], [0.464, 6.59], [0.549, 6.16], [0.684, 6.29], [0.782, 6.7], [0.807, 6.11], [0.852, 5.69], [0.91, 6.9], [1, 7.8]]
  );
  easeBends(course.points, course.landmarks[6].entry - 45, course.landmarks[10].exit + 45);
  easeBends(course.points, course.landmarks[0].entry - 45, course.landmarks[2].exit + 45);
  return course;
}
function monza() {
  const { points, landmarks, station } = trace(program);
  landmarks.at(-1).exit = station - 574.4;
  easeBends(points, landmarks.at(-1).entry - 55, landmarks.at(-1).exit + 55);
  easeBends(points, landmarks[8].entry - 55, landmarks[10].exit + 55);
  const heightAt = gradedProfile([
    [0, 0, 3e-3],
    [620, 1.97, 4e-3],
    [1020, 4.14, 6e-3],
    [1470, 6.23, 4e-3],
    [1800, 7.39, 2e-3],
    [2090, 7.94, 2e-3],
    [2370, 8.35, 0],
    [2590, 8.15, -3e-3],
    [2700, 6.73, -0.024],
    [2890, -0.78, -0.041],
    [3027, -4.45, 0],
    [3170, -3.34, 0.012],
    [3470, -0.85, 7e-3],
    [3760, 0.47, 0],
    [4020, 0.14, -2e-3],
    [4440, -0.73, -2e-3],
    [4830, -1.51, -1e-3],
    [4980, -1.64, 0],
    [5220, -1.42, 2e-3],
    [5793, 0, 3e-3]
  ]);
  const widthAt = profile([[0, 6], [0.1, 6], [0.109, 5.86], [0.117, 5.12], [0.18, 5.6], [0.27, 5.5], [0.32, 5.88], [0.371, 5.22], [0.45, 5], [0.5, 5.31], [0.6, 5.5], [0.652, 5.89], [0.75, 5.69], [0.84, 5.79], [0.92, 6], [1, 6]]);
  const turns = new Map(landmarks.map((mark) => [mark.turn, mark]));
  const at = (turn) => turns.get(turn).distance;
  const sectors = [0, at(4) - 233, at(8) - 215, 5793];
  const speedTrap = at(1) - 212;
  const bankAt = profile([
    [0, 0],
    [520, 0],
    [at(1) - 20, 8e-3],
    [at(2) + 6, -8e-3],
    [740, 0],
    [817, 0],
    [at(3) - 105, 0.013],
    [at(3) + 117, 0.013],
    [1400, 0],
    [at(4) - 65, 0],
    [at(4) - 13, -9e-3],
    [at(5) + 16, 9e-3],
    [at(5) + 82, 0],
    [at(6) - 93, 0],
    [at(6) - 34, 0.023],
    [at(6) + 29, 0.023],
    [at(6) + 114, 0],
    [at(7) - 78, 0],
    [at(7) - 12, 0.026],
    [at(7) + 15, 0.026],
    [at(7) + 95, 0],
    [at(0) - 91, 0],
    [at(0), -8e-3],
    [at(0) + 83, 0],
    [3013, 9e-3],
    [3043, 9e-3],
    [3123, 0],
    [at(8) - 90, 0],
    [at(8) - 12, -0.017],
    [at(9), 0.014],
    [at(10) + 4, -0.014],
    [at(10) + 114, 0],
    [turns.get(11).entry - 87, 0],
    [at(11), 0.024],
    [at(11) + 93, 0.025],
    [turns.get(11).exit - 36, 0.014],
    [turns.get(11).exit + 69, 0],
    [5793, 0]
  ].map(([metres, slope]) => [metres / 5793, slope]));
  return { points, landmarks, width: 5.75, widthAt, heightAt, bankAt, sectors, speedTrap, addMonzaDetails, fitMonzaEdges };
}
function easeBends(points, start, end) {
  const stations = [0];
  for (let index = 1; index < points.length; index++) stations.push(stations.at(-1) + points[index].distanceTo(points[index - 1]));
  const softened = [];
  let segment = 1;
  for (let distance = start; distance <= end; distance += 3) {
    const position = new Vector3();
    while (stations[segment] < distance - 24) segment++;
    let cursor = segment;
    for (let offset = -24; offset <= 24; offset += 3) {
      const sample = distance + offset;
      while (stations[cursor] < sample) cursor++;
      const fraction = (sample - stations[cursor - 1]) / (stations[cursor] - stations[cursor - 1]);
      const weight = (9 - Math.abs(offset) / 3) / 81;
      position.addScaledVector(points[cursor - 1], weight * (1 - fraction));
      position.addScaledVector(points[cursor], weight * fraction);
    }
    softened.push(position);
  }
  const entry = stations.findIndex((distance) => distance >= start);
  const exit = stations.findIndex((distance) => distance > end);
  points.splice(entry, exit - entry, ...softened);
}
function spa() {
  const { points, landmarks } = trace([
    [210],
    [17, 153, 1, "La Source"],
    [570],
    [132, -29, 2, "Eau Rouge"],
    [154, 39, 3, "Raidillon I"],
    [201, -27, 4, "Raidillon II"],
    [1188.2340435688955],
    [54, 68, 5, "Les Combes I"],
    [33],
    [66, -57, 6, "Les Combes II"],
    [53],
    [112, 74, 7, "Malmedy"],
    [225],
    [49, 148, 8, "Bruxelles"],
    [129],
    [89, -67, 9, "No Name"],
    [274.4312805316517],
    [169, -56, 10, "Pouhon I"],
    [98],
    [144, -44, 11, "Pouhon II"],
    [292],
    [74, 90, 12, "Fagnes I"],
    [72],
    [64, -63, 13, "Fagnes II"],
    [206],
    [101, 85, 14, "Stavelot"],
    [179],
    [161, 77, 15, "Paul Fr\xE8re"],
    [550.129088267229],
    [313, -20, 16, "Blanchimont I"],
    [332],
    [198, -34, 17, "Blanchimont II"],
    [331],
    [22, 103, 18, "Bus Stop I"],
    [28],
    [19, -80, 19, "Bus Stop II"],
    [295]
  ]);
  const valley = landmarks[1].distance;
  easeBends(points, landmarks[1].entry - 40, landmarks[3].exit + 40);
  const heightAt = gradedProfile([
    [0, 0, 0.012],
    [landmarks[0].distance, 3.2, 0],
    [334, -0.2, -0.057],
    [590, -17.5, -0.074],
    [775, -29, -0.056],
    [valley, -31.6, 0],
    [valley + 62, -26.33, 0.17],
    [valley + 182, -5.93, 0.17],
    [valley + 250, 0.53, 0.02],
    [1200, 2.7, 0.032],
    [1480, 15.8, 0.056],
    [1940, 43.5, 0.06],
    [2230, 59.4, 0.046],
    [landmarks[6].distance, 70.6, 0],
    [2790, 62.9, -0.058],
    [landmarks[7].distance, 54.6, -0.049],
    [3150, 45.3, -0.041],
    [3440, 27.5, -0.069],
    [landmarks[9].distance, 18.2, -0.053],
    [3850, 7.1, -0.036],
    [4160, -5.5, -0.035],
    [4410, -12.4, -0.019],
    [landmarks[13].distance, -18.2, -0.016],
    [landmarks[14].distance, -21.5, 0],
    [5370, -16.2, 0.022],
    [5770, -6.3, 0.024],
    [6100, -0.4, 6e-3],
    [6290, 0.17, 0],
    [6600, -2.2, 0],
    [6720, -1.9, 4e-3],
    [7004, 0, 0.012]
  ]);
  const widthAt = profile([[0, 7.5], [0.035, 7.2], [0.116, 6.4], [0.16, 6], [0.33, 6.7], [0.421, 6.2], [0.51, 6.85], [0.677, 6], [0.83, 6.21], [0.945, 7.1], [1, 7.5]]);
  return { points, landmarks, width: 6.4, widthAt, heightAt };
}
function leMans() {
  const { points, landmarks } = trace([
    [295],
    [325, 41, 0, "Dunlop"],
    [61],
    [51, -47, 0, "Dunlop Chicane I"],
    [26],
    [69, 44, 0, "Dunlop Chicane II"],
    [181],
    [139, -58, 0, "Esses I"],
    [45],
    [129, 52, 0, "Esses II"],
    [237],
    [106, 86, 0, "Tertre Rouge"],
    [1740],
    [98, 28, 0, "Hunaudi\xE8res I"],
    [27],
    [73, -48, 0, "Chicane I"],
    [38],
    [124, 20],
    [1710],
    [86, -27, 0, "Hunaudi\xE8res II"],
    [25],
    [76, 49, 0, "Chicane II"],
    [24],
    [141, -22],
    [1274.9003817473],
    [441, 12, 0, "Kink"],
    [141],
    [31, 120, 0, "Mulsanne"],
    [725],
    [740, 9],
    [1260.4113563082913],
    [218, 32, 0, "Indianapolis I"],
    [47],
    [55, -92, 0, "Indianapolis II"],
    [331],
    [30, 96, 0, "Arnage"],
    [1576.487154284455],
    [472, -10],
    [365],
    [115, 62, 0, "Porsche"],
    [67],
    [151, -42, 0, "Pont"],
    [79],
    [144, -34, 0, "Karting"],
    [21],
    [109, 56, 0, "Corvette"],
    [119, -30, 0, "Maison Blanche"],
    [186],
    [285, 49],
    [196],
    [41, -47, 0, "Ford I"],
    [22],
    [66, 56, 0, "Ford II"],
    [71],
    [38, -62, 0, "Raccordement I"],
    [27],
    [37, 67, 0, "Raccordement II"],
    [239]
  ]);
  easeBends(points, landmarks[15].entry - 60, landmarks[19].exit + 70);
  easeBends(points, landmarks[0].entry - 50, landmarks[4].exit + 70);
  const heightAt = gradedProfile([
    [0, 0, 9e-3],
    [290, 4.8, 0.023],
    [550, 11.9, 0.019],
    [735, 13.8, 0],
    [910, 11, -0.029],
    [1120, 4.1, -0.023],
    [1210, 2.7, 0],
    [1420, 4.6, 0.015],
    [1670, 7.4, 0],
    [2280, 5.7, -3e-3],
    [3180, 2.7, -4e-3],
    [3740, 0.2, -4e-3],
    [4490, -1.4, 0],
    [5310, 0.9, 5e-3],
    [6100, 5.3, 8e-3],
    [6630, 8.6, 0],
    [6870, 6.2, -0.019],
    [7190, -0.7, -0.022],
    [7490, -4.4, 0],
    [8020, -3, 4e-3],
    [8560, -2, 0],
    [9100, -5.7, -0.011],
    [9550, -10.8, -7e-3],
    [9700, -11.6, 0],
    [10170, -9.1, 6e-3],
    [10860, -4.5, 9e-3],
    [11320, -0.8, 0],
    [11650, -2.1, -6e-3],
    [12010, -4.4, 0],
    [12350, -1.8, 0.011],
    [12730, 0.6, 0],
    [13170, -1.9, 0],
    [13430, -1.4, 5e-3],
    [13626, 0, 9e-3]
  ]);
  const widthAt = profile([[0, 7.2], [0.063, 6.5], [0.15, 5.6], [0.255, 6.3], [0.334, 5.5], [0.392, 6.2], [0.48, 5.4], [0.519, 6.2], [0.578, 4.9], [0.689, 5.4], [0.724, 4.8], [0.812, 5.3], [0.88, 6.2], [0.95, 5.9], [1, 7.2]]);
  return { points, landmarks, width: 5.7, widthAt, heightAt };
}

// geometry.js
var eifel = [
  [0, 0],
  [0, -95],
  [0, -156],
  [-24, -206, "Nordkehre"],
  [-68, -210],
  [-121, -174],
  [-167, -172],
  [-216, -194],
  [-258, -256],
  [-330, -371],
  [-409, -414],
  [-501, -442, "Hatzenbach"],
  [-557, -507],
  [-580, -614],
  [-618, -699],
  [-687, -738],
  [-733, -792],
  [-744, -851],
  [-723, -907],
  [-682, -944],
  [-668, -1e3],
  [-680, -1057],
  [-653, -1108],
  [-582, -1148, "Hocheichen"],
  [-540, -1202],
  [-515, -1298],
  [-490, -1486],
  [-493, -1674],
  [-517, -1838],
  [-529, -1955, "Quiddelbacher H\xF6he"],
  [-506, -2070],
  [-463, -2148],
  [-391, -2205, "Flugplatz"],
  [-294, -2246],
  [-162, -2270],
  [-20, -2284],
  [141, -2328],
  [297, -2398],
  [495, -2502],
  [707, -2596],
  [820, -2684, "Schwedenkreuz"],
  [871, -2802],
  [893, -2970],
  [897, -3050],
  [918, -3096],
  [960, -3118, "Aremberg"],
  [1008, -3100],
  [1044, -3028],
  [1091, -2892],
  [1156, -2740],
  [1212, -2673],
  [1278, -2570],
  [1308, -2442],
  [1362, -2310],
  [1451, -2185, "Fuchsr\xF6hre"],
  [1478, -2100],
  [1482, -1985],
  [1525, -1892],
  [1618, -1828],
  [1662, -1766],
  [1691, -1734, "Adenauer Forst"],
  [1736, -1735],
  [1768, -1769],
  [1811, -1783],
  [1851, -1759],
  [1935, -1675],
  [2017, -1619],
  [2110, -1602],
  [2221, -1633],
  [2311, -1716, "Metzgesfeld"],
  [2331, -1800],
  [2309, -1888],
  [2229, -1950],
  [2178, -2020],
  [2195, -2101],
  [2286, -2190],
  [2380, -2290],
  [2399, -2370],
  [2362, -2410],
  [2308, -2420],
  [2228, -2399],
  [2146, -2409, "Kallenhard"],
  [2065, -2492],
  [2046, -2591],
  [1989, -2676],
  [1885, -2721],
  [1803, -2795],
  [1780, -2890],
  [1801, -2960],
  [1838, -3032],
  [1843, -3080],
  [1812, -3119, "Wehrseifen"],
  [1756, -3130],
  [1701, -3149],
  [1689, -3193],
  [1715, -3244],
  [1800, -3402],
  [1818, -3521],
  [1800, -3616, "Breidscheid"],
  [1788, -3677],
  [1837, -3720],
  [1989, -3763],
  [2052, -3828],
  [2046, -3907],
  [2006, -4006, "Ex-M\xFChle"],
  [2005, -4141],
  [2055, -4281],
  [2191, -4461, "Lauda-Links"],
  [2232, -4589],
  [2239, -4706],
  [2266, -4784],
  [2333, -4802, "Bergwerk"],
  [2405, -4771],
  [2549, -4682],
  [2706, -4628],
  [2894, -4601],
  [3034, -4544],
  [3142, -4454],
  [3236, -4322],
  [3353, -4235],
  [3505, -4186, "Kesselchen"],
  [3657, -4178],
  [3843, -4225],
  [3992, -4298, "Mutkurve"],
  [4107, -4409],
  [4184, -4519],
  [4274, -4618],
  [4396, -4663],
  [4588, -4670],
  [4749, -4648],
  [4882, -4567],
  [4959, -4454],
  [4978, -4379, "Klostertal"],
  [4953, -4315],
  [4858, -4243],
  [4806, -4164],
  [4790, -4052],
  [4807, -3896],
  [4836, -3837],
  [4875, -3802],
  [4923, -3794, "Karussell"],
  [4968, -3816],
  [4997, -3861],
  [4996, -3944],
  [4989, -4037],
  [5018, -4114],
  [5103, -4178],
  [5249, -4216],
  [5317, -4287],
  [5340, -4362],
  [5408, -4435],
  [5488, -4455, "Hohe Acht"],
  [5598, -4424],
  [5655, -4348],
  [5660, -4279],
  [5629, -4191],
  [5651, -4118],
  [5724, -4046, "Hedwigsh\xF6he"],
  [5731, -3982],
  [5704, -3928],
  [5618, -3878],
  [5574, -3827],
  [5576, -3765, "Wippermann"],
  [5620, -3716],
  [5717, -3680],
  [5760, -3628],
  [5753, -3569],
  [5661, -3462],
  [5635, -3391],
  [5652, -3327, "Eschbach"],
  [5727, -3266],
  [5758, -3204],
  [5743, -3130],
  [5649, -3044],
  [5581, -3010],
  [5551, -2942],
  [5553, -2878],
  [5607, -2794],
  [5602, -2719, "Br\xFCnnchen"],
  [5531, -2661],
  [5415, -2614],
  [5325, -2548],
  [5279, -2453, "Eiskurve"],
  [5273, -2312],
  [5295, -2135],
  [5276, -1961],
  [5208, -1827, "Pflanzgarten I"],
  [5068, -1722],
  [5017, -1627],
  [5030, -1522],
  [5082, -1426],
  [5069, -1328],
  [4977, -1243, "Pflanzgarten II"],
  [4865, -1195],
  [4753, -1120],
  [4673, -1016],
  [4602, -948],
  [4494, -887],
  [4396, -815],
  [4340, -733],
  [4310, -603],
  [4303, -456],
  [4342, -309, "Schwalbenschwanz"],
  [4345, -239],
  [4307, -183],
  [4220, -152],
  [4176, -117],
  [4164, -56, "Kleines Karussell"],
  [4183, 0],
  [4251, 56],
  [4298, 126],
  [4292, 218],
  [4219, 297, "Galgenkopf"],
  [4118, 343],
  [3988, 367],
  [3870, 372],
  [3570, 382],
  [1800, 441],
  [1440, 453],
  [1236, 460],
  [1070, 466],
  [834, 534, "Antoniusbuche"],
  [679, 612],
  [556, 704],
  [440, 762],
  [341, 765, "Tiergarten"],
  [240, 732],
  [173, 668],
  [147, 596],
  [150, 503],
  [117, 436],
  [42, 403, "Hohenrain"],
  [9, 355],
  [22, 299],
  [62, 262],
  [67, 224],
  [45, 193],
  [13, 166],
  [0, 122],
  [0, 65]
];
var eifelSamples;
function sampleEifel() {
  const knots = eifel.map(([east, south]) => new Vector3(east, 0, south));
  const curve = new CatmullRomCurve3(knots, true);
  const divisions = knots.length * 8, coordinates = new Float64Array((divisions + 1) * 2);
  const current = new Vector3(), previous = new Vector3(), corners2 = [];
  let distance = 0;
  for (let sample = 0; sample <= divisions; sample++) {
    curve.getPoint(sample / divisions, current);
    if (sample) distance += current.distanceTo(previous);
    coordinates[sample * 2] = current.x;
    coordinates[sample * 2 + 1] = current.z;
    previous.copy(current);
    if (sample % 8 === 0 && sample < divisions) {
      const [east, south, name] = eifel[sample / 8];
      if (name) corners2.push({ name, east, south, distance, offset: sample * 2 });
    }
  }
  for (const corner of corners2) {
    const { east, south, offset } = corner;
    const cross = (east - coordinates[offset - 4]) * (coordinates[offset + 5] - south) - (south - coordinates[offset - 3]) * (coordinates[offset + 4] - east);
    corner.direction = cross > 0 ? "R" : "L";
  }
  return { coordinates, corners: corners2, distance };
}
function nordschleife(length) {
  const { coordinates, corners: corners2, distance } = eifelSamples ??= sampleEifel();
  const points = new Array(coordinates.length / 2);
  for (let index = 0; index < points.length; index++) points[index] = new Vector3(coordinates[index * 2], 0, coordinates[index * 2 + 1]);
  const landmarks = corners2.map((corner) => ({ name: corner.name, turn: 0, distance: corner.distance * length / distance, direction: corner.direction }));
  const station = (name) => landmarks.find((mark) => mark.name === name).distance / length;
  const heightAt = profile([[0, 0], [0.048, -56], [0.087, -82], [0.12, -47], [0.16, -37], [station("Fuchsr\xF6hre"), -132], [0.242, -97], [0.276, -121], [station("Breidscheid"), -259], [station("Bergwerk"), -211], [0.48, -134], [0.54, -33], [station("Hohe Acht"), 44], [0.636, 9], [0.676, -34], [0.7, -23], [0.744, -67], [0.81, -36], [0.915, 15], [0.964, -21], [1, 0]]);
  const widthAt = profile([[0, 6.1], [0.02, 5], [0.053, 4.45], [0.127, 5.2], [0.2, 4.89], [0.244, 4.6], [0.31, 4.85], [0.391, 4.36], [0.432, 5.13], [0.5, 4.65], [0.605, 4.48], [0.646, 5], [0.71, 4.45], [0.769, 4.58], [0.843, 5.18], [0.918, 5.5], [0.97, 4.46], [1, 6.1]]);
  return { points, landmarks, width: 5, widthAt, heightAt };
}

// mapped-course.js
function terrainProfile(length, elevations3, override2) {
  const samples = elevations3.slice(0, -1);
  const spacing = length / samples.length;
  const at = (index) => samples[(index + samples.length) % samples.length];
  const smooth = samples.map((value, index) => (at(index - 2) + 4 * at(index - 1) + 6 * value + 4 * at(index + 1) + at(index + 2)) / 16);
  const keys = smooth.map((height, index) => {
    const before = smooth.at(index - 1), after = smooth[(index + 1) % smooth.length];
    return [index * spacing, height - smooth[0], (after - before) / (2 * spacing)];
  });
  keys.push([length, 0, keys[0][2]]);
  return gradedProfile(override2 ? override2(keys, smooth[0]) : keys);
}
function smoothCenterline(nodes) {
  const stations = [0];
  nodes.forEach((point, index) => stations.push(stations.at(-1) + point.distanceTo(nodes[(index + 1) % nodes.length])));
  const length = stations.at(-1), count = Math.round(length / 3), step = length / count;
  let segment = 0;
  const samples = Array.from({ length: count }, (_, index) => {
    const distance = index * step;
    while (stations[segment + 1] < distance) segment++;
    const ratio = (distance - stations[segment]) / (stations[segment + 1] - stations[segment]);
    return nodes[segment].clone().lerp(nodes[(segment + 1) % nodes.length], ratio);
  });
  const at = (index) => samples[(index + count) % count];
  const bends = samples.map((point, index) => {
    const incoming = point.clone().sub(at(index - 4)), outgoing = at(index + 4).clone().sub(point);
    return incoming.angleTo(outgoing) / (4 * step);
  });
  const points = samples.map((point, index) => {
    let curvature = 0;
    for (let offset = -6; offset <= 6; offset++) curvature += bends[(index + offset + count) % count] * (7 - Math.abs(offset)) / 49;
    const sigma = Math.min(17, Math.sqrt(2.6 / Math.max(curvature, 1e-3)));
    const radius = Math.ceil(6 * sigma / step), center = new Vector3();
    let total = 0;
    for (let offset = -radius; offset <= radius; offset++) {
      const broad = Math.exp(-0.25 * (offset * step / sigma) ** 2);
      const weight = 2 * broad * broad - Math.SQRT1_2 * broad;
      center.addScaledVector(at(index + offset), weight);
      total += weight;
    }
    return center.divideScalar(total);
  });
  const origin = points[0].clone();
  return points.map((point) => point.sub(origin));
}
function mappedCourse(length, { centerline: centerline3, elevations: elevations3, adjustStart: adjustStart2, override: override2, turns, widths }) {
  const nodes = [];
  for (let index = 0; index < centerline3.length; index += 2) nodes.push(new Vector3(centerline3[index] / 10, 0, centerline3[index + 1] / 10));
  adjustStart2?.(nodes);
  const points = smoothCenterline(nodes);
  const landmarks = turns.map(([turn, name, distance, signed, entry, exit]) => ({ turn, name, distance, radius: Math.abs(signed), direction: signed > 0 ? "R" : "L", entry, exit }));
  const widthAt = profile(widths.map(([station, width]) => [station / length, width]));
  return { points, landmarks, heightAt: terrainProfile(length, elevations3, override2), widthAt, width: widthAt(0) };
}

// watkins-data.js
var centerline = [
  0,
  0,
  0,
  -2902,
  13,
  -3260,
  27,
  -3341,
  50,
  -3397,
  88,
  -3454,
  158,
  -3522,
  241,
  -3572,
  331,
  -3599,
  478,
  -3617,
  617,
  -3611,
  744,
  -3597,
  1663,
  -3507,
  1813,
  -3471,
  1872,
  -3462,
  2355,
  -3402,
  2617,
  -3366,
  2738,
  -3350,
  2903,
  -3317,
  3025,
  -3282,
  3146,
  -3244,
  3291,
  -3187,
  3429,
  -3116,
  3548,
  -3030,
  3636,
  -2954,
  3738,
  -2858,
  3837,
  -2740,
  3947,
  -2576,
  4014,
  -2462,
  4091,
  -2294,
  4154,
  -2138,
  4200,
  -1986,
  4245,
  -1762,
  4315,
  -1382,
  4340,
  -1264,
  4362,
  -1181,
  4388,
  -1100,
  4418,
  -1022,
  4467,
  -920,
  4544,
  -769,
  4635,
  -627,
  4710,
  -529,
  4800,
  -419,
  4934,
  -286,
  5018,
  -212,
  5134,
  -122,
  5402,
  64,
  5700,
  278,
  5833,
  392,
  5990,
  550,
  6106,
  679,
  6221,
  824,
  6320,
  954,
  6422,
  1114,
  6474,
  1197,
  6532,
  1300,
  6601,
  1444,
  6657,
  1566,
  6735,
  1757,
  6771,
  1863,
  6811,
  2008,
  6860,
  2237,
  6874,
  2374,
  6887,
  2498,
  7409,
  7698,
  7391,
  7878,
  7357,
  7966,
  7283,
  8083,
  7191,
  8173,
  7143,
  8234,
  7120,
  8300,
  7118,
  8395,
  7135,
  8597,
  7147,
  8760,
  7157,
  8909,
  7169,
  9005,
  7199,
  9078,
  7287,
  9173,
  7432,
  9313,
  7513,
  9460,
  7549,
  9587,
  7613,
  9892,
  7667,
  10351,
  7662,
  10682,
  7619,
  10860,
  7536,
  11026,
  7417,
  11193,
  7275,
  11354,
  7041,
  11527,
  6813,
  11603,
  6592,
  11655,
  6374,
  11651,
  6121,
  11596,
  5873,
  11487,
  5661,
  11330,
  5464,
  11132,
  4927,
  10558,
  4062,
  9577,
  3947,
  9446,
  3859,
  9374,
  3769,
  9332,
  3629,
  9268,
  3479,
  9241,
  3382,
  9234,
  3269,
  9246,
  3157,
  9270,
  3033,
  9309,
  2948,
  9358,
  2853,
  9434,
  2780,
  9526,
  2724,
  9621,
  2686,
  9706,
  2663,
  9830,
  2642,
  9980,
  2645,
  10154,
  2657,
  10305,
  2963,
  12847,
  2986,
  13137,
  2985,
  13311,
  2955,
  13457,
  2890,
  13584,
  2776,
  13709,
  2629,
  13785,
  2441,
  13843,
  2228,
  13830,
  2050,
  13755,
  1919,
  13654,
  1841,
  13572,
  1749,
  13409,
  1698,
  13272,
  1640,
  13005,
  886,
  8009,
  866,
  7850,
  873,
  7702,
  940,
  7548,
  1066,
  7436,
  1202,
  7358,
  1360,
  7322,
  1532,
  7333,
  1695,
  7374,
  1922,
  7471,
  3519,
  8136,
  3653,
  8186,
  3794,
  8204,
  3885,
  8191,
  4040,
  8135,
  4162,
  8050,
  4311,
  7869,
  4371,
  7697,
  4391,
  7537,
  3605,
  4848,
  3561,
  4718,
  3508,
  4606,
  3433,
  4492,
  3370,
  4424,
  3297,
  4352,
  3192,
  4277,
  3068,
  4211,
  2979,
  4175,
  2858,
  4149,
  2736,
  4139,
  2511,
  4137,
  732,
  4146,
  613,
  4140,
  508,
  4117,
  413,
  4072,
  298,
  3989,
  187,
  3870,
  105,
  3750,
  49,
  3635,
  14,
  3475,
  -6,
  3044,
  0,
  2758
];
var elevations = [
  480.57,
  480.45,
  480.32,
  480.17,
  480.02,
  479.85,
  479.67,
  479.49,
  479.3,
  479.1,
  478.88,
  478.62,
  478.36,
  478.08,
  477.79,
  477.5,
  477.22,
  476.93,
  476.65,
  476.35,
  476.04,
  475.72,
  475.37,
  475,
  474.61,
  474.22,
  473.81,
  473.4,
  472.98,
  472.53,
  472.02,
  471.53,
  471.08,
  470.63,
  470.09,
  469.51,
  468.96,
  468.47,
  467.94,
  467.42,
  466.88,
  466.37,
  465.81,
  465.27,
  464.85,
  464.45,
  464.02,
  463.55,
  463.07,
  462.63,
  462.21,
  461.76,
  461.27,
  460.82,
  460.44,
  460.11,
  459.76,
  459.42,
  459.08,
  458.66,
  458.25,
  457.86,
  457.46,
  457,
  456.62,
  456.24,
  455.83,
  455.59,
  455.34,
  455.2,
  455.04,
  454.99,
  455.01,
  455.08,
  455.22,
  455.43,
  455.8,
  456.21,
  456.74,
  457.37,
  458.13,
  459.01,
  459.97,
  460.99,
  462.07,
  463.16,
  464.22,
  465.26,
  466.27,
  467.22,
  468.14,
  468.99,
  469.79,
  470.55,
  471.26,
  471.95,
  472.57,
  473.17,
  473.72,
  474.24,
  474.72,
  475.14,
  475.5,
  475.83,
  476.1,
  476.29,
  476.43,
  476.49,
  476.52,
  476.55,
  476.6,
  476.72,
  476.72,
  476.67,
  476.6,
  476.57,
  476.56,
  476.56,
  476.49,
  476.46,
  476.46,
  476.47,
  476.47,
  476.49,
  476.52,
  476.55,
  476.64,
  476.75,
  476.88,
  477.07,
  477.19,
  477.37,
  477.61,
  477.86,
  478.1,
  478.34,
  478.61,
  478.91,
  479.21,
  479.49,
  479.76,
  480.03,
  480.3,
  480.58,
  480.86,
  481.14,
  481.43,
  481.72,
  482.02,
  482.32,
  482.62,
  482.91,
  483.17,
  483.43,
  483.69,
  483.94,
  484.19,
  484.43,
  484.66,
  484.91,
  485.17,
  485.41,
  485.65,
  485.9,
  486.14,
  486.39,
  486.63,
  486.88,
  487.14,
  487.41,
  487.7,
  487.98,
  488.27,
  488.54,
  488.82,
  489.11,
  489.39,
  489.67,
  489.93,
  490.2,
  490.47,
  490.73,
  490.98,
  491.21,
  491.43,
  491.66,
  491.89,
  492.13,
  492.38,
  492.62,
  492.87,
  493.12,
  493.3,
  493.45,
  493.64,
  493.82,
  494,
  494.2,
  494.43,
  494.64,
  494.86,
  495.08,
  495.29,
  495.45,
  495.59,
  495.76,
  495.95,
  496.15,
  496.37,
  496.53,
  496.66,
  496.75,
  496.81,
  496.8,
  496.74,
  496.68,
  496.64,
  496.6,
  496.48,
  496.42,
  496.42,
  496.34,
  496.32,
  496.14,
  496.07,
  495.94,
  495.85,
  495.74,
  495.64,
  495.34,
  495.11,
  494.76,
  494.28,
  493.87,
  493.37,
  492.82,
  492.22,
  491.56,
  490.89,
  490.08,
  489.27,
  488.49,
  487.76,
  487.14,
  486.61,
  486.21,
  485.8,
  485.48,
  485.25,
  485.07,
  484.9,
  484.79,
  484.69,
  484.54,
  484.31,
  484.06,
  483.77,
  483.4,
  482.97,
  482.54,
  482.12,
  481.7,
  481.17,
  480.64,
  480.23,
  479.83,
  479.38,
  478.88,
  478.38,
  477.85,
  477.31,
  476.77,
  476.19,
  475.47,
  474.84,
  474.14,
  473.42,
  472.81,
  472.12,
  471.43,
  470.83,
  470.22,
  469.54,
  468.85,
  468.16,
  467.58,
  467.06,
  466.48,
  465.99,
  465.52,
  465.05,
  464.59,
  464.11,
  463.61,
  463.13,
  462.67,
  462.21,
  461.77,
  461.32,
  460.86,
  460.41,
  459.93,
  459.44,
  458.95,
  458.46,
  457.98,
  457.5,
  457.02,
  456.55,
  456.08,
  455.6,
  455.11,
  454.63,
  454.15,
  453.67,
  453.23,
  452.85,
  452.57,
  452.4,
  452.33,
  452.4,
  452.55,
  452.87,
  453.28,
  453.77,
  454.43,
  455.13,
  455.93,
  456.7,
  457.52,
  458.45,
  459.22,
  460.08,
  460.81,
  461.68,
  462.41,
  463.22,
  464.03,
  464.69,
  465.4,
  466.1,
  466.75,
  467.4,
  468.08,
  468.72,
  469.35,
  469.96,
  470.55,
  471.14,
  471.7,
  472.23,
  472.71,
  473.18,
  473.68,
  474.15,
  474.58,
  474.97,
  475.34,
  475.72,
  476.1,
  476.45,
  476.77,
  477.06,
  477.35,
  477.65,
  477.93,
  478.21,
  478.46,
  478.67,
  478.84,
  479.03,
  479.21,
  479.39,
  479.57,
  479.72,
  479.85,
  479.97,
  480.05,
  480.12,
  480.18,
  480.23,
  480.27,
  480.32,
  480.35,
  480.36,
  480.34,
  480.27,
  480.19,
  480.11,
  480.04,
  479.96,
  479.88,
  479.8,
  479.71,
  479.6,
  479.42,
  479.2,
  478.81,
  478.47,
  478.07,
  477.76,
  477.56,
  477.27,
  477.03,
  476.72,
  476.36,
  476.03,
  475.61,
  475.18,
  474.81,
  474.46,
  474.26,
  473.96,
  473.95,
  473.85,
  473.98,
  474.19,
  474.54,
  475.1,
  475.62,
  476.34,
  477.04,
  477.81,
  478.56,
  479.32,
  480.12,
  480.71,
  481.39,
  481.94,
  482.4,
  482.86,
  483.19,
  483.46,
  483.66,
  483.84,
  483.98,
  484.07,
  484.11,
  484.07,
  483.97,
  483.87,
  483.77,
  483.69,
  483.63,
  483.54,
  483.48,
  483.47,
  483.45,
  483.4,
  483.4,
  483.39,
  483.39,
  483.4,
  483.42,
  483.45,
  483.57,
  483.63,
  483.7,
  483.79,
  483.92,
  484.05,
  484.14,
  484.24,
  484.32,
  484.4,
  484.46,
  484.54,
  484.64,
  484.74,
  484.82,
  484.88,
  484.89,
  484.93,
  484.93,
  484.99,
  485.06,
  485.15,
  485.22,
  485.26,
  485.3,
  485.39,
  485.48,
  485.58,
  485.69,
  485.78,
  485.86,
  485.93,
  485.93,
  485.94,
  485.94,
  485.9,
  485.85,
  485.81,
  485.97,
  486.09,
  486.14,
  486.16,
  486.14,
  486.12,
  486.09,
  485.95,
  485.85,
  485.68,
  485.59,
  485.48,
  485.34,
  485.24,
  485.13,
  484.93,
  484.73,
  484.52,
  484.36,
  484.24,
  484.12,
  483.97,
  483.84,
  483.73,
  483.63,
  483.51,
  483.39,
  483.29,
  483.18,
  483.07,
  482.94,
  482.82,
  482.71,
  482.59,
  482.49,
  482.39,
  482.3,
  482.18,
  482.04,
  481.9,
  481.76,
  481.62,
  481.48,
  481.36,
  481.26,
  481.15,
  481.04,
  480.92,
  480.82,
  480.7,
  480.57
];

// grandprix.js
function watkinsGlen(length) {
  const turns = [
    [1, "The 90", 350, 39, 288, 414],
    [2, "Esses I", 700, 150, 602, 848],
    [3, "Esses II", 950, -156, 848, 1072],
    [4, "Esses III", 1230, 225, 1072, 1365],
    ["4A", "Inner Loop I", 1911, 56, 1883, 1924],
    ["4B", "Inner Loop II", 1948, -25, 1924, 1961],
    ["4C", "Inner Loop III", 2026, -31, 2012, 2043],
    ["4D", "Inner Loop IV", 2072, 63, 2043, 2092],
    [5, "Outer Loop", 2309, 120, 2123, 2484],
    [6, "Chute", 2806, -70, 2691, 2919],
    [7, "Toe", 3301, 60, 3173, 3429],
    [8, "Heel", 3995, 53, 3931, 4085],
    [9, "Off Camber", 4310, -59, 4256, 4382],
    [10, "Turn 10", 4732, -95, 4660, 4802],
    [11, "Turn 11", 5026, 72, 4979, 5085]
  ];
  const widths = [[0, 7.26], [451, 7.15], [1146, 6.24], [1868, 6.43], [2655, 6.2], [3209, 5.97], [3796, 6.31], [4138, 6.04], [4833, 6.54], [length, 7.26]];
  return { ...mappedCourse(length, { centerline, elevations, turns, widths }), glenBridge: 5160.3, recordId: "US5-glen-5430" };
}
function venue(names, turns, finish, height, width) {
  const labels = names.split("|");
  return circuit(turns.map((turn, index) => [...turn, labels[index]]), finish, height, width);
}
function contouredVenue(length, names, turns, finish, sections, bends) {
  const labels = names.split("|");
  const { points, landmarks, station } = traceTurns(turns.map((turn, index) => [...turn, labels[index]]), finish);
  for (const [first, last] of bends) {
    easeBends(points, landmarks[first - 1].entry - 40, landmarks[last - 1].exit + 40);
  }
  const distances = [0, ...landmarks.map((mark) => mark.distance * length / station), length];
  const heightAt = gradedProfile(sections.map(([height, grade], index) => [distances[index], height, grade]));
  const widthAt = profile(sections.map(([, , width], index) => [distances[index] / length, width / 2]));
  return { points, landmarks, heightAt, widthAt, width: widthAt(0) };
}
function fourApex(course) {
  const bend = course.landmarks[7];
  const directions = course.points.map((point, index, points) => points[Math.min(index + 1, points.length - 1)].clone().sub(points[Math.max(0, index - 1)]).normalize());
  let station = 0, previous = course.points[0].clone();
  for (const [index, point] of course.points.entries()) {
    station += point.distanceTo(previous);
    previous.copy(point);
    if (station <= bend.entry || station >= bend.exit) continue;
    const phase = (station - bend.entry) / (bend.exit - bend.entry);
    const shift = 1.86 * Math.sin(phase * Math.PI * 4) ** 2;
    point.x -= directions[index].z * shift;
    point.z += directions[index].x * shift;
  }
  return course;
}
function estoril(length) {
  const { points, landmarks } = traceTurns([
    [310, 30, 109, "Curva 1"],
    [192.92534, 35, 63, "Curva 2"],
    [174.75227, 36, 178, "Curva 3"],
    [123.05461, 41, -182, "VIP"],
    [239.766, 95, 26, "Curva 5"],
    [437.33819, 59, -180, "Parab\xF3lica Interior"],
    [335.22761, 46, 134, "Orelha"],
    [125.74747, 58, 60, "Curva 8"],
    [71.45909, 17.5, -145, "Gancho I"],
    [12.88679, 18, 146, "Gancho II"],
    [18.48733, 120, 57, "Esses I"],
    [51.61912, 40, -89, "Esses II"],
    [53.15513, 111, 183, "Parab\xF3lica Ayrton Senna"]
  ], 675.686);
  const widthAt = profile([
    [0, 7],
    [landmarks[2].exit / length, 7],
    [landmarks[3].entry / length, 5],
    [landmarks[7].exit / length, 5],
    [landmarks[8].entry / length, 9],
    [landmarks[9].exit / length, 9],
    [landmarks[10].distance / length, 7],
    [1, 7]
  ]);
  const heightAt = gradedProfile([
    [0, 0, -6e-3],
    [360, -2.6, 0],
    [840, 0.7, 0.011],
    [1090, 1.2, -9e-3],
    [1390, -0.9, 0],
    [1910, 2.4, 0.013],
    [2150, 4, 0],
    [2420, 1.3, 0],
    [2540, 4.1, 0.04],
    [2630, 8.9375, 0.0675],
    [2690, 12.9875, 0.0675],
    [2780, 16.025, 0],
    [2890, 12.967, -0.0556],
    [3020, 5.739, -0.0556],
    [3160, 1.847, 0],
    [3530, 2.3, 0],
    [length, 0, -6e-3]
  ]);
  return { points, landmarks, heightAt, widthAt, width: 7, recordId: "PT2-4182" };
}
var venues = {
  US4: () => venue(
    "First Corner|Chicane Exit|Infield I|Infield II|Hairpin|Kink|Back Straight|Esses I|Esses II|Esses III|Oval Approach|Short Chute|Banking",
    [
      [481.76688, 38, 109.73611],
      [44.84677, 54, -49.27017],
      [86.51201, 99, 118.67113],
      [101.69251, 122, -42.66871],
      [171.81566, 44, -96.3238],
      [73.8516, 143, 66.23494],
      [236.46776, 77, 84.98738],
      [441.07655, 39, 77.03386],
      [93.81952, 28, -110.56341],
      [55.8958, 43, 60.02945],
      [223.59704, 88, 47.99888],
      [105.75439, 281, 16.27577],
      [246.55959, 258, 77.85858]
    ],
    404.07278,
    [[0, 0], [0.125, 0.91], [0.295, -1.7], [0.435, 0.85], [0.641, -0.8], [0.837, 1.2], [1, 0]],
    [[0, 8.7], [0.119, 8.1], [0.246, 6.4], [0.329, 6.21], [0.488, 6.5], [0.623, 6.2], [0.72, 6.8], [0.809, 8.66], [1, 8.7]]
  ),
  US5: watkinsGlen,
  ZA: () => venue(
    "The Kink|Crowthorne Approach|Crowthorne|Jukskei|Barbeque|Sunset|Clubhouse|Esses I|Esses II|Leukop|Mineshaft I|Mineshaft II|Crocodiles I|Crocodiles II|Cheetah|Ingwe",
    [
      [346.36035, 93, -61.1701],
      [55.00072, 147, 31.41578],
      [207.63642, 52, -125.58726],
      [101.38537, 89, 70.96657],
      [166.53876, 127, -73.40552],
      [120.18029, 159, 51.63526],
      [273.39571, 68, -110.45718],
      [115.89047, 88, 76.94461],
      [71.55388, 90, -77.54067],
      [187.99978, 51, -109.59896],
      [177.6958, 103, 90.82173],
      [49.68225, 173, 47.12778],
      [82.6871, 93, -87.21173],
      [159.05545, 87, -79.13388],
      [81.05782, 93, 78.51078],
      [165.39691, 57, -83.31724]
    ],
    211.14163,
    [[0, 0], [0.132, -15.3], [0.26, -24], [0.408, 9.4], [0.501, -5.4], [0.617, 16], [0.773, -16], [0.87, -7.4], [1, 0]],
    [[0, 7.53], [0.126, 6.3], [0.195, 7.1], [0.326, 6.17], [0.476, 6.53], [0.611, 7.31], [0.713, 6.28], [0.814, 6.24], [0.937, 6.91], [1, 7.53]]
  ),
  BR2: () => venue(
    "Curva 1|Kink|Curva 3|Sul|Lagoa I|Lagoa II|Norte|Curva 8|Curva 9|Curva 10|Jun\xE7\xE3o",
    [
      [773.27241, 60, 114.75774],
      [216.12084, 168, -37.55902],
      [146.03765, 104, 133.10172],
      [286.87426, 75, -113.15823],
      [90.44729, 108, 77.25093],
      [181.01039, 157, -51.57014],
      [385.35154, 64, 134.85913],
      [160.25065, 181, 43.83526],
      [189.40685, 87, -90.97825],
      [276.93742, 79, 84.87704],
      [242.41001, 170, 64.58383]
    ],
    440.01536,
    [[0, 0], [0.18, -1.09], [0.318, 0.8], [0.533, -0.67], [0.671, 0.34], [0.804, 1.2], [1, 0]],
    [[0, 7.55], [0.198, 7.14], [0.388, 6.27], [0.548, 6.41], [0.65, 6.87], [0.789, 6.15], [0.913, 6.24], [1, 7.55]]
  ),
  AR: () => venue(
    "Curva 1|Esses I|Esses II|Curva 4|Curva 5|Curva 6|Grande|Esses III|Esses IV|Horquilla|Kink I|Kink II|Curva 13|Curva 14|Curva 15|Final",
    [
      [485.25406, 65, 79.31765],
      [42.96825, 54, -68.17781],
      [122.84815, 104, 79.8062],
      [152.33392, 62, 122.46829],
      [118.63172, 84, -96.87829],
      [184.82022, 46, 77.63069],
      [106.19455, 186, 55.48088],
      [86.96693, 66, -54.16688],
      [124.06408, 91, -107.45395],
      [185.54244, 28, 127.84262],
      [65.50054, 183, -37.62434],
      [79.25024, 225, 39.54024],
      [149.05783, 74, 85.93962],
      [128.71031, 52, 70.72454],
      [68.25773, 83, -73.67774],
      [135.74531, 110, 59.22828]
    ],
    303.16292,
    [[0, 0], [0.177, 1.8], [0.298, -1.4], [0.466, 2.7], [0.648, -2.2], [0.832, 0.97], [1, 0]],
    [[0, 7.53], [0.141, 6.7], [0.269, 6.14], [0.399, 6.45], [0.564, 6.17], [0.622, 6.91], [0.799, 6.21], [0.94, 6.65], [1, 7.53]]
  ),
  ES2: () => venue(
    "Salida I|Salida II|IFEMA|Avenida|Norte I|Norte II|Descent I|Descent II|Descent III|Curva 10|Curva 11|La Monumental|Valdebebas I|Valdebebas II|Curva 15|Curva 16|Curva 17|South I|South II|Chicane I|Chicane II|Final",
    [
      [180.14452, 69, -51.49248],
      [25.27368, 86, 72.01703],
      [106.12889, 130, 54.86984],
      [149.01471, 54, -94.24595],
      [185.27027, 118, 51.01943],
      [239.82472, 73, 85.94305],
      [147.73167, 87, -49.78659],
      [95.86749, 120, 45.06023],
      [82.89134, 183, 39.95728],
      [169.26041, 74, -76.48095],
      [78.80564, 56, 41.13911],
      [142.66002, 181, 174],
      [178.7776, 70, -72.69537],
      [73.00134, 116, -83.14406],
      [55.57213, 99, 54.09149],
      [142.50611, 131, 41.63233],
      [43.72171, 144, 51.68438],
      [169.38998, 56, -77.95607],
      [180.05798, 72, 69.29585],
      [120.47964, 65, 55.16824],
      [53.07211, 34, -67.21419],
      [63.60645, 77, 97.13741]
    ],
    174.70383,
    [[0, 0], [0.128, 2.6], [0.248, 8.1], [0.31, 10.3], [0.389, -11.1], [0.582, -2.72], [0.706, 4.3], [0.864, -3.78], [1, 0]],
    [[0, 7.55], [0.057, 6.52], [0.174, 7.51], [0.31, 6.4], [0.382, 6.13], [0.551, 7.88], [0.637, 6.62], [0.761, 6.47], [0.93, 6.21], [1, 7.55]]
  ),
  SA: () => venue(
    "Chicane I|Chicane II|Kink|Esses I|Esses II|Esses III|Esses IV|Esses V|Esses VI|Esses VII|Kink I|Kink II|Hairpin|Corniche I|Corniche II|Chicane I|Chicane II|Seafront I|Seafront II|Seafront III|Seafront IV|Esses I|Esses II|Esses III|Bay I|Bay II|Final Hairpin",
    [
      [246.73858, 42, -76.46226],
      [39.54888, 47, 65.72339],
      [98.01445, 502, 11.53149],
      [196.0441, 75, -51.9758],
      [46.98375, 117, 41.39138],
      [69.30566, 164, -36.55772],
      [121.26859, 115, 37.79661],
      [62.25898, 161, -36.49],
      [57.8822, 146, 42.22978],
      [80.43953, 142, -40.17374],
      [142.19573, 255, 24.98709],
      [127.917, 589, -16.36874],
      [234.14698, 69, -151.74655],
      [83.58861, 344, -20.5793],
      [109.83848, 383, 20.44174],
      [152.46059, 111, 40.13101],
      [33.76113, 119, -38.92029],
      [128.22878, 324, -20.89167],
      [62.02604, 233, -17.3851],
      [98.7939, 314, 20.49205],
      [160.15364, 291, -21.07104],
      [164.09618, 106, -51.97821],
      [50.92662, 110, 48.42152],
      [54.26003, 162, 40.5996],
      [132.76813, 447, -15.69045],
      [138.66804, 512, 18.00082],
      [162.65214, 47, -175.45563]
    ],
    245.98603,
    [[0, 0], [0.113, 0.36], [0.209, -1.4], [0.346, 0.43], [0.446, 1.6], [0.604, -0.63], [0.761, 1.25], [0.874, -1.2], [1, 0]],
    [[0, 7.6], [0.05, 7.92], [0.121, 6.1], [0.259, 6.18], [0.441, 7.63], [0.572, 6.25], [0.75, 6.51], [0.792, 6.19], [0.935, 7.81], [1, 7.6]]
  ),
  US2: () => venue(
    "Stadium I|Stadium II|Stadium III|Esses I|Esses II|Esses III|Marina I|Marina II|Kink I|Kink II|Hairpin|Underpass I|Underpass II|Chicane I|Chicane II|Exit|Hairpin|Stadium IV|Stadium V",
    [
      [250.05982, 47, 116.16866],
      [86.10701, 91, -73.88248],
      [77.95384, 139, 57.76064],
      [197.97147, 124, -61.80715],
      [51.13766, 86, 49.8217],
      [58.95421, 83, -49.27391],
      [83.64029, 73, -87.97837],
      [31.79981, 131, -46.03293],
      [300.63084, 594, 19.79767],
      [229.71362, 428, -19.66897],
      [342.09425, 31, -139.51052],
      [112.94923, 101, 84.15715],
      [49.75939, 105, 32.31302],
      [78.40114, 23, -56.59487],
      [23.93134, 29, 63.3724],
      [39.83934, 36, -77.31215],
      [946.83302, 27, -158.00402],
      [96.04095, 119, 37.20577],
      [158.97999, 186, -50.53166]
    ],
    290.80276,
    [[0, 0], [0.13, 0.8], [0.264, -0.7], [0.531, 1.1], [0.601, -1.6], [0.641, 4.2], [0.687, -0.6], [0.861, 1.4], [1, 0]],
    [[0, 7.8], [0.055, 8.1], [0.117, 6.54], [0.21, 6.19], [0.315, 7.2], [0.55, 7.9], [0.615, 5.78], [0.642, 5.1], [0.687, 6.94], [0.849, 8.17], [0.92, 6.48], [1, 7.8]]
  ),
  QA: () => venue(
    "First Corner|Sweeper|Kink|Double Right I|Double Right II|Hairpin|Right|Esses I|Esses II|Long Left|Kink|Triple I|Triple II|Triple III|Left|Final Corner",
    [
      [604.22337, 74, 93.65157],
      [158.04659, 87, -79.18632],
      [96.23203, 186, 55.63291],
      [296.86843, 106, 82.34205],
      [72.38991, 107, 56.86371],
      [223.03806, 42, -93.14941],
      [218.02582, 72, 104.24003],
      [168.53735, 152, 57.54587],
      [90.56507, 126, -47.99265],
      [118.77329, 54, -110.46293],
      [204.22754, 234, 42.54304],
      [173.67723, 143, 59.4722],
      [37.83952, 136, 56.16213],
      [37.43606, 158, 49.51198],
      [163.50905, 97, -80.5258],
      [224.72928, 86, 113.35165]
    ],
    351.47585,
    [[0, 0], [0.179, 2.1], [0.27, 0.8], [0.43, -1.4], [0.594, 1.7], [0.715, 1.2], [0.883, -0.86], [1, 0]],
    [[0, 7.4], [0.116, 7.55], [0.22, 6.21], [0.341, 6.12], [0.421, 6.9], [0.548, 6.25], [0.719, 6.5], [0.861, 6.28], [0.925, 6.87], [1, 7.4]]
  ),
  US3: () => venue(
    "Grid I|Grid II|Paddock I|Paddock II|Koval|Sphere I|Sphere II|Sphere III|Sphere IV|Sands|Strip Entry|Strip I|Strip II|Chicane I|Chicane II|Chicane III|Harmon",
    [
      [172.28972, 44, -147.14922],
      [32.69838, 85, -49.38877],
      [67.53899, 111, 69.11063],
      [122.19047, 141, 81.71135],
      [868.62764, 47, 75.61483],
      [166.5741, 194, -36.93094],
      [58.92038, 76, -91.4818],
      [30.8352, 71, -84.21174],
      [71.35409, 129, 40.72292],
      [97.31583, 77, 32.45199],
      [559.33149, 46, -110.14201],
      [370.391, 495, -22.62447],
      [595.02727, 650, 15.81837],
      [432.60719, 38, -93.3175],
      [68.67874, 44, 67.7625],
      [33.7401, 57, -82.53146],
      [295.04293, 356, -25.41466]
    ],
    271.23126,
    [[0, 0], [0.186, -3.2], [0.304, -5.1], [0.432, -2.8], [0.547, 6.2], [0.717, 3.2], [0.825, 7.8], [1, 0]],
    [[0, 7.9], [0.04, 7.21], [0.162, 6.35], [0.281, 6.87], [0.379, 6.3], [0.475, 6.67], [0.542, 7.23], [0.635, 8.9], [0.809, 8.3], [0.862, 6.14], [0.972, 7.1], [1, 7.9]]
  ),
  FR2: () => venue(
    "Verrerie I|Verrerie II|Chicane I|Chicane II|Chicane III|Sainte-Baume|Lac|Mistral I|Mistral II|Signes|Beausset|Bendor|Garlaban|Lac|Pont",
    [
      [661.04797, 91, -65.24025],
      [29.77496, 80, 68.42465],
      [268.43968, 70, 85.90444],
      [40.9455, 50, -44.88579],
      [38.36647, 33, -47.34746],
      [91.96364, 85, 191.84815],
      [64.10733, 254, -37.99632],
      [843.36763, 64, -55.06702],
      [56.82308, 61, 67.00722],
      [790.24882, 203, 68.33428],
      [253.53192, 138, 110.44542],
      [112.27538, 82, -88.69441],
      [113.72386, 41, 76.5339],
      [148.97613, 87, -56.81529],
      [101.80471, 38, 87.54847]
    ],
    435.98729,
    [[0, 0], [0.144, -3.8], [0.287, -7.6], [0.488, 2.5], [0.699, 11.2], [0.81, 13.7], [0.911, 7.3], [1, 0]],
    [[0, 7.8], [0.145, 7.11], [0.238, 6.6], [0.304, 6.7], [0.49, 7.54], [0.702, 6.57], [0.761, 6.1], [0.851, 6.46], [0.913, 6.89], [1, 7.8]]
  ),
  TR: (length) => fourApex(contouredVenue(length, "Downhill|Sweeper|Kink|Descent|Esses I|Esses II|Summit|Four Apex|Chicane I|Chicane II|Kink|Stadium I|Stadium II|Stadium III", [
    [308.05949, 61, -91.91539],
    [108.22411, 316, 90.60601],
    [186.46013, 86, -91.45972],
    [37.90601, 55, -55.7621],
    [207.27368, 52, -72.34966],
    [62.34111, 75, 68.51379],
    [300.68255, 78, 96.89536],
    [317.60879, 185, -184.74272],
    [285.1123, 35, -88.19192],
    [43.64153, 65, 71.22642],
    [265.42008, 428, 30.27077],
    [514.76558, 30, -127.82563],
    [109.0525, 34, 108.63176],
    [56.38287, 42, -113.897]
  ], 287.24234, [
    [0, -0.028, 15.6],
    [-14.3, -0.057, 21.5],
    [-17.4, 0, 14.7],
    [2.1, 0, 14.2],
    [-4.6, -0.061, 14.5],
    [-20.3, 0, 14.7],
    [-14.6, 0.077, 14.3],
    [19.8, 0, 14.8],
    [8.6, -0.032, 14],
    [-15.8, 0, 15.7],
    [-13.1, 0.026, 14.3],
    [2.4, 0.035, 14.5],
    [8.2, 0, 15.1],
    [3.6, -0.021, 14.3],
    [2.1, -3e-3, 14.5],
    [0, -0.028, 15.6]
  ], [[12, 14], [9, 10], [5, 6]])),
  FR3: (length) => contouredVenue(length, "Grande Courbe|Estoril I|Estoril II|Golf|Ad\xE9la\xEFde|Kink|N\xFCrburgring I|N\xFCrburgring II|180\xB0 Approach|180\xB0 Entry|180\xB0|Imola I|Imola II|Ch\xE2teau d\u2019Eau|Lyc\xE9e|Chicane I|Chicane II", [
    [228.37239, 124, -70.69277],
    [72.5636, 132, 107.36224],
    [41.80144, 190, 55.7639],
    [549.72369, 551, -26.19132],
    [232.73611, 23, 148.13652],
    [176.86055, 195, -38.183],
    [52.60248, 74, 46.68217],
    [33.40348, 78, -41.70695],
    [149.05491, 88, -52.76056],
    [42.01385, 75, 53.06349],
    [169.51002, 39, 88.70901],
    [110.06241, 72, -73.76149],
    [29.25375, 63, 46.86925],
    [199.44113, 245, 38.62432],
    [237.25689, 36, 91.88144],
    [46.89737, 32, -77.4893],
    [26.19322, 27, 63.69304]
  ], 219.34357, [
    [0, 6e-3, 15],
    [2.45, 8e-3, 13.2],
    [3.6, 0, 12.8],
    [3.08, -5e-3, 12.4],
    [0.24, -8e-3, 12.6],
    [-3.68, -0.019, 18],
    [-10, 0, 13.1],
    [-7.23, 0.023, 12.4],
    [-5.16, 0.018, 12.2],
    [-1.2, 0, 12.8],
    [-1.74, -0.01, 13.3],
    [-3.6, 0, 14.5],
    [-1.52, 0.027, 12.6],
    [1.76, 0.038, 12.3],
    [9.7, 0, 13.2],
    [4.51, -0.019, 14.1],
    [2.1, -0.018, 10],
    [0.76, -0.012, 11.5],
    [0, 6e-3, 15]
  ], [[15, 17], [12, 13], [7, 8], [1, 3]]),
  PT2: estoril,
  DE: () => venue(
    "Yokohama S|Arena I|Arena II|Arena III|Valvoline|Ford|Dunlop|Schumacher S I|Schumacher S II|RTL|Bit|Warsteiner|Veedol I|Veedol II|Veedol III|Coca-Cola",
    [
      [413.89124, 33, 106.8972],
      [104.68157, 52, -74.89599],
      [93.71616, 32, -135.93242],
      [52.64158, 43, 91.12812],
      [297.99204, 137, -70.56847],
      [143.67093, 79, 112.30738],
      [369.61573, 35, 123.58158],
      [329.87232, 133, -46.43601],
      [57.10175, 132, 61.06896],
      [350.95095, 78, -86.52713],
      [88.67144, 65, 97.8165],
      [143.36403, 198, 49.54825],
      [482.94213, 37, -83.48616],
      [34.83668, 41, 64.9033],
      [62.49961, 189, 29.11976],
      [131.76847, 43, 121.47512]
    ],
    380.79946,
    [[0, 0], [0.102, -8.6], [0.176, -2.1], [0.289, -17], [0.409, -40], [0.6, -11], [0.731, 6.3], [0.834, -1.8], [0.926, 9], [1, 0]],
    [[0, 7.8], [0.085, 8.5], [0.153, 6.4], [0.276, 6.18], [0.407, 7.18], [0.482, 6.25], [0.638, 6.57], [0.844, 6.18], [0.912, 7.23], [1, 7.8]]
  ),
  NL: (length) => contouredVenue(length, "Tarzanbocht|Gerlachbocht|Hugenholtz|Hunzeschrug|Rob Slotemaker|Scheivlak Approach|Scheivlak|Masterbocht|Bocht 9|Bocht 10|Hans Ernst I|Hans Ernst II|Kumho|Arie Luyendyk", [
    [296.60724, 56, 140.81337],
    [126.2291, 131, 50.9437],
    [115.12364, 44, -170.44629],
    [70.40484, 300, 28.67163],
    [62.95366, 289, -21.6832],
    [68.51334, 347, 28.45808],
    [158.0112, 145, 97.90035],
    [180.64278, 91, 74.39995],
    [92.85258, 52, 87.68299],
    [137.76674, 68, -114.9258],
    [546.67024, 33, 84.27544],
    [32.89528, 47, -101.39213],
    [77.41435, 73, 79.46544],
    [92.03419, 176, 95.83646]
  ], 274.79082, [
    [0, -3e-3, 14.36],
    [-1.2, -4e-3, 15.06],
    [-2.45, -7e-3, 11.36],
    [-3.8, 0, 14.46],
    [3.1, 0.039, 10.86],
    [7.9, 0.016, 11.4],
    [11.2, 0, 11.36],
    [5.3, -0.026, 11.6],
    [2.4, 0, 12.38],
    [3.7, 0, 12.2],
    [1.41, -0.012, 11.6],
    [-2.8, 0, 12.92],
    [-2.12, 0.011, 12.5],
    [1.7, 0, 13.6],
    [1.32, -2e-3, 14.2],
    [0, -3e-3, 14.36]
  ], [[11, 12], [4, 7]]),
  PT: () => {
    const course = venue("Primeira|Kink|Lagos|Uphill|Torre VIP|Valley|Climb|Samsung|Craig Jones|Portim\xE3o I|Portim\xE3o II|Kink|Sagres|Galp Approach|Galp", [
      [472.26681, 92, 81.37213],
      [69.42906, 215, 20.83001],
      [139.44948, 29, 108.84686],
      [107.51386, 124, -79.29366],
      [295.08114, 37, -123.9533],
      [150.27088, 240, 35.50434],
      [106.25448, 117, 98.97569],
      [74.02948, 41, 80.26886],
      [169.93575, 281, -44.12746],
      [186.88118, 49, 109.36977],
      [25.75351, 210, 35.45935],
      [194.43497, 104, -83.97034],
      [166.3004, 45, -98.28359],
      [169.4553, 56, 114.82824],
      [110.87561, 154, 104.17311]
    ], 229.47213, gradedProfile([
      [0, 0, 0.035],
      [250, 5.2, 0],
      [340, -0.2, -0.12],
      [414, -9.08, -0.12],
      [536, -16.4, 0],
      [678, -16.9, 0],
      [886, -13.6, 0.035],
      [1090, -4.3, 0.028],
      [1170, -3.6, 0],
      [1540, -17, 0],
      [1710, -11.73, 0.062],
      [2090, 11.83, 0.062],
      [2186, 14.8, 0],
      [2320, 9.4, -0.059],
      [2600, -4.5, 0],
      [2800, 3.14, 0.056],
      [2940, 9.2, 0.022],
      [3060, 10.5, 0],
      [3390, -2, 0],
      [3670, 6.8, 0.026],
      [3880, 8.6, 0],
      [4060, -5.8, -0.089],
      [4250, -13, 0],
      [4653, 0, 0.035]
    ]), [
      [0, 9],
      [0.1, 9],
      [0.128, 7.41],
      [0.198, 7.74],
      [0.273, 7],
      [0.334, 7.18],
      [0.49, 7.1],
      [0.571, 7],
      [0.69, 7],
      [0.79, 7.24],
      [0.901, 7],
      [0.952, 9],
      [1, 9]
    ]);
    for (const [first, last] of [[14, 15], [9, 12], [1, 3]]) {
      easeBends(course.points, course.landmarks[first - 1].entry - 40, course.landmarks[last - 1].exit + 40);
    }
    course.bankAt = (_fraction, curve = 0) => Math.max(-0.08, Math.min(0.08, curve * 1.6));
    return course;
  },
  IT3: (length) => contouredVenue(length, "San Donato|Luco|Poggio Secco|Materassi|Borgo San Lorenzo|Casanova|Savelli|Arrabbiata I|Arrabbiata II|Scarperia|Palagio|Correntaio|Biondetti I|Biondetti II|Bucine", [
    [486.13762, 57, 127],
    [185.51746, 68, -49.35032],
    [48.89131, 95, 97.71155],
    [297.51246, 69, -69.57549],
    [51.44504, 83, 77.32404],
    [134.29848, 194, 49.05565],
    [71.91983, 152, -60.99334],
    [232.78771, 104, 53.75442],
    [71.81747, 92, 50.53964],
    [232.40603, 72, 68.03471],
    [75.29057, 76, -74.8226],
    [335.02611, 85, 113.11383],
    [37.04677, 97, -53.2818],
    [209.47805, 126, 171.4897],
    [264.49129, 117, -140]
  ], 355.80752, [
    [0, 0.021, 14.2],
    [14.2, 7e-3, 14.9],
    [16.1, 0.029, 12.5],
    [21.6, 0, 12.7],
    [11.2, -0.021, 12.2],
    [8.4, -9e-3, 12.3],
    [4.9, -0.037, 12.5],
    [-5.6, -0.052, 12.2],
    [-14.8, 0, 12.7],
    [0.4, 0.084, 13.2],
    [16.6, 0, 13.8],
    [13.7, -0.024, 12.3],
    [6.3, -0.029, 13.2],
    [2.6, -8e-3, 12.6],
    [0.7, -0.013, 12.8],
    [-7.4, 0, 12.5],
    [0, 0.021, 14.2]
  ], [[10, 11], [6, 9], [4, 5], [2, 3]]),
  IT2: () => venue(
    "Kink|Tamburello I|Tamburello II|Tamburello III|Villeneuve I|Villeneuve II|Tosa|Piratella I|Piratella II|Descent|Acque Minerali I|Acque Minerali II|Acque Minerali III|Variante Alta I|Variante Alta II|Rivazza Approach|Rivazza I|Rivazza II|Traguardo",
    [
      [232.90655, 528, -15.30998],
      [245.00161, 66, -52.93419],
      [39.18167, 79, 67.03275],
      [40.94395, 177, -41.12997],
      [366.32125, 129, -36.62944],
      [48.27272, 84, 54.27097],
      [140.90642, 36, -121.72115],
      [328.88303, 121, -75.58502],
      [44.38358, 241, -27.75619],
      [142.46227, 335, 27.08554],
      [171.87301, 147, 34.86495],
      [70.93142, 116, -36.74428],
      [48.25738, 93, 55.15543],
      [263.76798, 45, 39.34082],
      [29.01122, 42, -48.1566],
      [99.26019, 229, -34.61324],
      [299.92276, 89, -82.94986],
      [41.5195, 87, -51.56562],
      [107.96558, 504, -12.65493]
    ],
    276.04923,
    [[0, 0], [0.152, -4.2], [0.304, -0.13], [0.364, 1.6], [0.448, 26.1], [0.51, 22.6], [0.615, 2.4], [0.729, 23.2], [0.782, 20.1], [0.875, -2.6], [1, 0]],
    [[0, 7.2], [0.14, 5.52], [0.286, 5.63], [0.35, 6.42], [0.45, 5.39], [0.598, 5.56], [0.667, 5.88], [0.726, 5.31], [0.861, 6.35], [0.929, 5.8], [1, 7.2]]
  ),
  DE3: () => venue(
    "Nordkurve|Einfahrt|Exit I|Exit II|Parabolika|Spitzkehre|Kink|Mercedes I|Mercedes II|Mercedes III|Mercedes IV|Mobil 1|Sachs|Stadium I|Stadium II|S\xFCdkurve I|S\xFCdkurve II",
    [
      [230.7949, 99, 71.41155],
      [374.914, 38, 100.35343],
      [33.99344, 86, -56.44466],
      [35.90225, 260, -28.11118],
      [103.51948, 1057, -30.18392],
      [227.8388, 22, 169.7594],
      [208.1079, 324, -28.7928],
      [216.51867, 43, 98.57934],
      [90.45455, 60, -72.19345],
      [75.7735, 195, -24.63204],
      [117.84085, 88, 72.94543],
      [180.44426, 108, 71.46839],
      [113.62651, 47, -114.07275],
      [43.90667, 180, -29.8946],
      [27.99078, 190, 34.22639],
      [92.51941, 99, 66.74748],
      [14.95696, 85, 58.834]
    ],
    214.05295,
    [[0, 0], [0.115, 1.8], [0.238, -1.2], [0.33, -0.3], [0.54, -2.5], [0.672, -1.2], [0.803, 0.3], [0.919, -0.9], [1, 0]],
    [[0, 7.1], [0.116, 6.85], [0.179, 7.33], [0.335, 6.3], [0.435, 8.42], [0.587, 7.38], [0.69, 6.47], [0.804, 6.93], [0.866, 6.09], [0.936, 6.35], [1, 7.1]]
  ),
  RU: () => venue(
    "Kink|Olympic Park|Medal Plaza|Plaza Exit|Arena I|Kink|Arena II|Arena III|Kink|Iceberg|Back Straight I|Back Straight II|Stadium I|Stadium II|Chicane I|Chicane II|Final Sector I|Final Sector II",
    [
      [198.15466, 1010, 13.14881],
      [349.21551, 39, 84.85119],
      [63.59503, 175, -218],
      [159.1349, 50, 68.223],
      [207.07018, 58, 68.67429],
      [203.13343, 305, 14.82252],
      [149.55239, 48, 63.04088],
      [238.78885, 71, 55.00698],
      [115.78383, 175, -25.71968],
      [167.96945, 43, 53.95201],
      [288.0406, 772, -17.59712],
      [311.80799, 417, 13.92023],
      [237.86279, 34, 95.39199],
      [52.92159, 113, -26.74106],
      [228.46259, 32, -111.28567],
      [44.56887, 34, 80.42191],
      [247.76425, 48, 67.94769],
      [233.90378, 44, 79.94203]
    ],
    270.95093,
    [[0, 0], [0.192, 0.9], [0.272, -0.1], [0.397, -1], [0.54, 0.7], [0.6, -0.6], [0.711, 0.5], [0.816, -0.7], [0.92, 0.25], [1, 0]],
    [[0, 7.54], [0.132, 8.36], [0.218, 6.56], [0.352, 6.25], [0.485, 6.37], [0.547, 6.51], [0.718, 6.32], [0.767, 7.34], [0.829, 6.16], [0.905, 6.41], [1, 7.54]]
  )
};

// laguna-heights.js
var elevations2 = [
  233.87,
  234.24,
  234.72,
  235.25,
  235.8,
  236.38,
  237,
  237.63,
  238.26,
  238.91,
  239.59,
  240.25,
  240.83,
  241.3,
  241.66,
  241.93,
  242.07,
  242.13,
  242.05,
  241.91,
  241.68,
  241.39,
  241.04,
  240.68,
  240.27,
  239.84,
  239.4,
  238.97,
  238.55,
  238.17,
  237.8,
  237.44,
  237.09,
  236.74,
  236.4,
  236.03,
  235.67,
  235.28,
  234.88,
  234.48,
  234.06,
  233.64,
  233.24,
  232.84,
  232.39,
  231.91,
  231.48,
  231.03,
  230.58,
  230.16,
  229.81,
  229.57,
  229.43,
  229.3,
  229.19,
  229.17,
  229.14,
  229.13,
  229.12,
  229.13,
  229.13,
  229.14,
  229.15,
  229.15,
  229.15,
  229.15,
  229.14,
  229.15,
  229.16,
  229.18,
  229.19,
  229.2,
  229.19,
  229.19,
  229.19,
  229.2,
  229.19,
  229.21,
  229.23,
  229.24,
  229.25,
  229.27,
  229.26,
  229.26,
  229.26,
  229.27,
  229.28,
  229.32,
  229.35,
  229.36,
  229.38,
  229.42,
  229.48,
  229.49,
  229.49,
  229.49,
  229.51,
  229.5,
  229.49,
  229.48,
  229.48,
  229.5,
  229.48,
  229.46,
  229.49,
  229.48,
  229.51,
  229.52,
  229.52,
  229.5,
  229.49,
  229.48,
  229.47,
  229.47,
  229.48,
  229.48,
  229.48,
  229.47,
  229.46,
  229.46,
  229.47,
  229.5,
  229.53,
  229.56,
  229.59,
  229.61,
  229.66,
  229.73,
  229.82,
  229.92,
  230.01,
  230.08,
  230.17,
  230.28,
  230.37,
  230.47,
  230.58,
  230.65,
  230.75,
  230.85,
  230.94,
  231.05,
  231.16,
  231.25,
  231.35,
  231.47,
  231.57,
  231.7,
  231.87,
  232.04,
  232.28,
  232.55,
  232.82,
  233.09,
  233.46,
  233.92,
  234.33,
  234.66,
  234.92,
  235.25,
  235.56,
  235.91,
  236.25,
  236.62,
  237.05,
  237.53,
  238.03,
  238.54,
  239.08,
  239.69,
  240.3,
  240.92,
  241.53,
  242.12,
  242.7,
  243.24,
  243.78,
  244.32,
  244.8,
  245.28,
  245.75,
  246.21,
  246.73,
  247.41,
  247.96,
  248.21,
  248.52,
  248.99,
  249.46,
  249.81,
  250.11,
  250.35,
  250.5,
  250.59,
  250.68,
  250.7,
  250.71,
  250.71,
  250.73,
  250.83,
  250.97,
  251.2,
  251.56,
  252.04,
  252.67,
  253.39,
  254.24,
  255.25,
  256.34,
  257.49,
  258.71,
  259.97,
  261.2,
  262.49,
  263.8,
  265.11,
  266.39,
  267.6,
  268.67,
  269.69,
  270.67,
  271.58,
  272.41,
  273.18,
  273.89,
  274.62,
  275.36,
  276.11,
  276.84,
  277.58,
  278.31,
  279.01,
  279.72,
  280.47,
  281.21,
  281.94,
  282.65,
  283.26,
  283.69,
  283.92,
  283.98,
  283.96,
  283.84,
  283.72,
  283.64,
  283.65,
  283.53,
  283.04,
  281.98,
  280.5,
  278.8,
  276.92,
  275.18,
  273.46,
  272,
  270.62,
  269.32,
  268.13,
  267.01,
  265.95,
  264.94,
  264,
  263.07,
  262.13,
  261.18,
  260.13,
  259,
  257.9,
  256.78,
  255.58,
  254.43,
  253.36,
  252.54,
  251.95,
  251.5,
  251.08,
  250.58,
  249.98,
  249.16,
  248.3,
  247.47,
  246.64,
  245.82,
  245.09,
  244.4,
  243.79,
  243.25,
  242.76,
  242.28,
  241.82,
  241.42,
  241.02,
  240.58,
  240.16,
  239.73,
  239.24,
  238.79,
  238.31,
  237.82,
  237.28,
  236.78,
  236.4,
  236.06,
  235.79,
  235.57,
  235.43,
  235.3,
  235.23,
  235.14,
  235.07,
  234.98,
  234.89,
  234.78,
  234.71,
  234.61,
  234.54,
  234.45,
  234.42,
  234.43,
  234.48,
  234.57,
  234.66,
  234.76,
  234.82,
  234.87,
  234.86,
  234.84,
  234.79,
  234.73,
  234.62,
  234.53,
  234.41,
  234.26,
  234.13,
  233.98,
  233.85,
  233.73,
  233.61,
  233.51,
  233.42,
  233.33,
  233.21,
  233.1,
  232.97,
  232.84,
  232.72,
  232.63,
  232.55,
  232.48,
  232.44,
  232.43,
  232.44,
  232.44,
  232.46,
  232.48,
  232.51,
  232.66,
  232.83,
  233.09,
  233.44,
  233.85
];

// circuit-structures.js
var white2 = 15790570;
var steel = 7964042;
var red2 = 12922674;
function structure(cube, tube, detail) {
  const positions = [], indices = [], colors = [], tint = new Color(), vertex = new Vector3();
  const axis = new Vector3(0, 1, 0), rotation = new Quaternion(), direction = new Vector3();
  const center = new Vector3(), matrix = new Matrix4(), scale = new Vector3();
  function part(shape, color) {
    const offset = positions.length / 3, source = shape.attributes.position;
    tint.setHex(color);
    const r = Math.round(tint.r * 65535), g = Math.round(tint.g * 65535), b = Math.round(tint.b * 65535);
    for (let i = 0; i < source.count; i++) {
      vertex.fromBufferAttribute(source, i).applyMatrix4(matrix);
      positions.push(vertex.x, vertex.y, vertex.z);
      colors.push(r, g, b);
    }
    for (const index of shape.index.array) indices.push(index + offset);
  }
  function box(x, y, z, w, h, d, color) {
    matrix.makeScale(w, h, d).setPosition(x, y, z);
    part(cube, color);
  }
  function face(points, color) {
    const offset = positions.length / 3;
    tint.setHex(color);
    const r = Math.round(tint.r * 65535), g = Math.round(tint.g * 65535), b = Math.round(tint.b * 65535);
    for (const [x, y, z] of points) {
      positions.push(x, y, z);
      colors.push(r, g, b);
    }
    for (let i = 2; i < points.length; i++) indices.push(offset, offset + i - 1, offset + i);
  }
  function roof(x, y, z, width, depth, rise, walls, tiles, overhang = 0.32) {
    const half = width * 0.5, end = depth * 0.5, slope = Math.atan2(rise, half);
    const length = Math.hypot(half, rise), trim = overhang / Math.cos(slope);
    face([[x - half, y, z + end], [x + half, y, z + end], [x, y + rise, z + end]], walls);
    face([[x + half, y, z - end], [x - half, y, z - end], [x, y + rise, z - end]], walls);
    for (const s of [-1, 1]) {
      matrix.makeRotationZ(-s * slope).scale(scale.set(length + trim, 0.17, depth + 2 * overhang));
      matrix.setPosition(x + s * (half + overhang) / 2, y + 0.038 + (rise - overhang * Math.tan(slope)) / 2, z);
      part(cube, tiles);
    }
    box(x, y + rise + 0.07, z, 0.2, 0.16, depth + 2 * overhang + 0.05, tiles);
  }
  function beam(a, b, size2, color, round = false) {
    center.fromArray(a);
    direction.fromArray(b).sub(center);
    const length = direction.length();
    center.addScaledVector(direction, 0.5);
    rotation.setFromUnitVectors(axis, direction.normalize());
    matrix.compose(center, rotation, scale.set(size2, length, size2));
    part(round ? tube : cube, color);
  }
  function railing(x, y, z, w, along = false) {
    const count = Math.ceil(w / 1.65);
    const at = (u, v) => along ? [x, y + v, z + u] : [x + u, y + v, z];
    for (let i = 0; i <= count; i++) beam(at(w * (i / count - 0.5), 0), at(w * (i / count - 0.5), 1.04), 0.068, steel);
    for (const h of detail ? [0.37, 0.69, 1.04] : [0.54, 1.04]) beam(at(-w / 2, h), at(w / 2, h), 0.058, white2);
  }
  function warningBoard(x, z, width, base, height) {
    const count = Math.round(2 * width / height), pitch = width / count;
    box(x, base + height * 0.5, z, width, height, 0.105, red2);
    for (let i = 0; i < count; i++) {
      const across = x - width / 2 + (i + 0.5) * pitch;
      box(across, base + height * (i % 2 ? 0.25 : 0.75), z + 0.057, pitch, 0.5 * height, 0.02, white2);
    }
    if (detail) for (const h of [base, base + height]) box(x, h, z, width + 0.08, 0.043, 0.16, steel);
  }
  function finish(material) {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Uint16BufferAttribute(colors, 3, true));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const mesh = new Mesh(geometry, material);
    mesh.receiveShadow = true;
    mesh.castShadow = detail;
    return mesh;
  }
  return { detail, box, beam, face, roof, railing, warningBoard, finish, vertexCount: () => positions.length / 3 };
}
function detachedStructure(detail, material, build) {
  const cube = new BoxGeometry(), tube = new CylinderGeometry(0.5, 0.5, 1, detail ? 12 : 7);
  const batch = structure(cube, tube, detail);
  build(batch);
  const mesh = batch.finish(material);
  cube.dispose();
  tube.dispose();
  return mesh;
}
function reserveFootprint(scene, x, z, yaw, width, depth) {
  const entries = scene.userData.circuitFootprints ??= [];
  const c = Math.cos(yaw), s = Math.sin(yaw), nx = Math.ceil(width / 21), nz = Math.ceil(depth / 21);
  const w = width / nx, d = depth / nz;
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const u = w * (i + 0.5) - width * 0.5, v = d * (j + 0.5) - depth * 0.5;
    entries.push([x + c * u + s * v, z - s * u + c * v, c, s, w * 0.5 + 1, d * 0.5 + 1]);
  }
}

// laguna-spectators.js
var skins = [9525823, 12550744, 15250568, 7162167, 13736822];
var jeans = [2634818, 4216952, 6185307, 3752268, 7693650];
var caps = [15197406, 12072236, 2116480, 3421498];
var hair = [3418662, 4798769, 9136456, 7891548];
var dark = 2107436;
function standingFan(face, near, ground, x, z, fx, fz, height, shirt, seed) {
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const pick = (list) => list[Math.floor(random() * list.length)];
  const skin = pick(skins), pants = pick(jeans), hat = random() < 0.67 ? pick(caps) : null, hairColor = pick(hair);
  const action = random(), camera = action < 0.19, wave = action > 0.8, raised = random() < 0.5 ? -1 : 1;
  const pitch = (random() - 0.5) * 0.41, c = Math.cos(pitch), s = Math.sin(pitch);
  const forwardX = fx * c - fz * s, forwardZ = fz * c + fx * s;
  const stance = 0.086 + 0.042 * random(), step = (random() - 0.5) * 0.155;
  const at = (u, y, v) => [x + forwardZ * u + forwardX * v, y, z - forwardX * u + forwardZ * v];
  const floor = (u, v) => {
    const [p, , q] = at(u, 0, v);
    return ground(p, q);
  };
  const base = (floor(-stance, -step) + floor(stance, step)) * 0.5;
  const lean = (random() - 0.5) * 0.072, tilt = camera ? 0.046 : random() * 0.045;
  const pos = (u, h, v) => at(u + lean * h, base + height * h, v + tilt * h);
  const extra = (points, color) => near.push([points, color]);
  function solid(draw, lower, upper, color, back = color) {
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      draw([lower[i], lower[next], upper[next], upper[i]], i === 2 ? back : color);
    }
    draw(upper, color);
    draw([lower[3], lower[2], lower[1], lower[0]], color);
  }
  function ring(u, h, v, w, d) {
    return [pos(u - w, h, v + d), pos(u + w, h, v + d), pos(u + w, h, v - d), pos(u - w, h, v - d)];
  }
  function block(draw, u, h, v, w, t, d, color) {
    solid(draw, ring(u, h, v, w, d), ring(u, h + t, v, w, d), color);
  }
  for (const side of [-1, 1]) {
    const u = side * stance, v = side * step;
    const sole = [[-0.062, 0.169], [0.062, 0.169], [0.062, -0.071], [-0.062, -0.071]].map(([a, b]) => at(u + a, floor(u + a, v + b) - 0.012, v + b));
    const ankle = Math.max(...sole.map((p) => p[1])) + 0.082;
    const shoe = sole.map(([a, , b]) => [a, ankle, b]);
    solid(face, sole, shoe, dark);
    const shin = [at(u - 0.05, ankle - 0.02, v + 0.052), at(u + 0.05, ankle - 0.02, v + 0.052), at(u + 0.05, ankle - 0.02, v - 0.052), at(u - 0.05, ankle - 0.02, v - 0.052)];
    const knee = ring(u * 0.88, 0.282, v * 0.58 + 0.039, 0.059, 0.073);
    solid(face, shin, knee, pants);
    solid(face, knee, ring(side * 0.078, 0.535, 0, 0.081, 0.103), pants);
  }
  const hem = ring(0, 0.481, 0, 0.166, 0.115), shoulders = ring(0, 0.786, 0, 0.214, 0.118);
  solid(face, hem, shoulders, shirt);
  solid(face, shoulders, ring(0, 0.823, 0.013, 0.107, 0.088), shirt);
  block(face, 0, 0.813, 0.028, 0.058, 0.063, 0.058, skin);
  solid(face, ring(0, 0.855, 0.049, 0.067, 0.08), ring(0, 0.974, 0.037, 0.092, 0.097), skin, hairColor);
  solid(face, ring(0, 0.952, 0.032, 0.096, 0.103), ring(0, 1, 0.02, 0.079, 0.087), hat ?? hairColor);
  for (const side of [-1, 1]) {
    const lifted = wave && raised === side;
    const elbowH = camera ? 0.736 : lifted ? 0.915 : 0.629;
    const elbowU = side * (camera ? 0.249 : lifted ? 0.347 : 0.222);
    const elbowV = camera ? 0.197 : lifted ? 0.069 : 0.062;
    const shoulder = ring(side * 0.203, 0.776, 0, 0.06, 0.079);
    const elbow = ring(elbowU, elbowH, elbowV, 0.047, 0.05);
    const handH = camera ? 0.911 : lifted ? 1.091 : 0.499;
    const handU = camera ? side * 0.096 : lifted ? side * 0.294 : side * 0.173;
    const handV = camera ? 0.216 : lifted ? 0.098 : 0.147;
    const hand = ring(handU, handH, handV, 0.036, 0.045);
    if (lifted) solid(face, shoulder, elbow, shirt);
    else solid(face, elbow, shoulder, shirt);
    if (lifted || camera) solid(face, elbow, hand, skin);
    else solid(face, hand, elbow, skin);
    if (near) block(extra, handU, handH - 0.017, handV, 0.04, 0.052, 0.045, skin);
  }
  if (!near) return;
  if (hat != null) block(extra, 0, 0.947, 0.151, 0.102, 0.011, 0.066, hat);
  if (camera) {
    block(extra, 0, 0.886, 0.205, 0.103, 0.064, 0.057, dark);
    block(extra, 0.017, 0.895, 0.314, 0.041, 0.045, 0.065, 4805210);
    block(extra, 0.017, 0.898, 0.385, 0.036, 0.039, 9e-3, 1450284);
  } else if (random() < 0.42) block(extra, 0, 0.915, 0.143, 0.083, 0.021, 0.016, 2503745);
}
function finishCrowd(face, near) {
  let count = 0;
  for (const [points, color] of near) {
    face(points, color);
    count += 3 * (points.length - 2);
  }
  return count;
}
function updateCrowd(mesh, distanceSquared) {
  const suffix = mesh.userData.crowdDetailIndices;
  if (!suffix) return;
  const geometry = mesh.geometry, far = geometry.index.count - suffix;
  const radius = geometry.drawRange.count === far ? 142 : 171;
  const count = distanceSquared < radius * radius ? geometry.index.count : far;
  if (geometry.drawRange.count !== count) geometry.setDrawRange(0, count);
}

// laguna-split-rail.js
function splitRail({ beam, face, detail }, stations, side, ground) {
  const boards = [9925709, 9070661, 10320212, 8873541, 9924682];
  const steel4 = 6446935, grain = 11899494;
  const posts = stations.map(([x, y, z], i) => {
    const start = stations[Math.max(0, i - 1)], end = stations[Math.min(i + 1, stations.length - 1)];
    const dx = end[0] - start[0], dz = end[2] - start[2], length = Math.hypot(dx, dz);
    const tx = length ? dx / length : 0, tz = length ? dz / length : -1;
    const point = (along, h, inward) => [x + along * tx + inward * tz * side, y + h, z + along * tz - inward * tx * side];
    const terminal = i === 0 || i === stations.length - 1;
    const half = terminal ? 0.094 : 0.071, cap = terminal ? 1.268 : 1.218;
    function ring(h, w) {
      const points = [point(-w, h, w), point(w, h, w), point(w, h, -w), point(-w, h, -w)];
      return side > 0 ? points.reverse() : points;
    }
    const base = ring(-0.16, half), head = ring(cap - 0.024, half);
    const top = detail ? ring(cap, half - 0.024) : head;
    for (const p of base) p[1] = Math.min(p[1], ground(p[0], p[2]) - 0.085);
    for (let k = 0; k < 4; k++) {
      const j = (k + 1) % 4;
      face([base[k], base[j], head[j], head[k]], boards[(i + k % 2) % boards.length]);
      if (detail) face([head[k], head[j], top[j], top[k]], grain);
    }
    face(top, grain);
    return { point, half };
  });
  for (let i = 1; i < posts.length; i++) {
    const a = posts[i - 1], b = posts[i], offset = i % 2 ? 1 : -1;
    for (const h of [0.43, 1.04]) {
      beam(a.point(-0.044, h, offset * (a.half + 0.046)), b.point(0.044, h, offset * (b.half + 0.046)), 0.113, boards[(i + (h > 1 ? 2 : 0)) % boards.length]);
      if (detail) for (const [post, along] of [[a, 0.023], [b, -0.023]]) {
        const outer = post.half + 0.104;
        beam(post.point(along, h, offset * (outer - 0.018)), post.point(along, h, offset * (outer + 0.016)), 0.039, steel4, true);
      }
    }
  }
  if (!detail || posts.length < 2) return;
  for (const i of [0, posts.length - 1]) {
    const a = posts[i], b = posts[i ? i - 1 : 1];
    beam(a.point(0, 1.11, -0.233), b.point(0, 0.21, -0.233), 0.086, 7689016);
    for (const [post, h] of [[a, 1.11], [b, 0.21]]) beam(post.point(0, h, -0.276), post.point(0, h, -post.half + 0.01), 0.071, steel4);
    if (posts.length === 2) break;
  }
}

// laguna-hillside-access.js
var halfWidth = 0.91;
var railOffset = halfWidth - 0.087;
var treadRun = 0.5;
var walkGrade = 0.15;
var timber = 8413503;
var tread = 11641226;
var nosing = 12891291;
var steel2 = 7172462;
var gravel = 9865073;
var corkscrewAccess = { station: 2540, exitStation: 2544, near: 1.45, far: 13.4, width: 2 * halfWidth };
function inHillsideAccess(x, z, start, end, margin = 0.54) {
  const dx = end[0] - start[0], dz = end[1] - start[1], square = dx * dx + dz * dz;
  const mix2 = square ? Math.max(0, Math.min(1, ((x - start[0]) * dx + (z - start[1]) * dz) / square)) : 0;
  return Math.hypot(x - start[0] - dx * mix2, z - start[1] - dz * mix2) < halfWidth + margin;
}
function hillsideAccessLayout(start, end, ground) {
  const dx = end[0] - start[0], dz = end[1] - start[1], length = Math.hypot(dx, dz);
  if (!Number.isFinite(length) || length < 0.1) return null;
  const count = Math.ceil(length / treadRun), run = length / count, rx = dz / length, rz = -dx / length;
  const at = (s, u) => [start[0] + s * dx + u * rx, start[1] + s * dz + u * rz];
  const offsets = [-halfWidth, -railOffset, -0.6, -0.3, 0, 0.3, 0.6, railOffset, halfWidth];
  const rows = [];
  for (let i = 0; i <= 4 * count; i++) {
    const heights = offsets.map((u) => ground(...at(i / (4 * count), u)));
    if (!heights.every(Number.isFinite)) return null;
    rows.push({ high: Math.max(...heights), edge: [heights[0], heights.at(-1)], foot: [heights[1], heights.at(-2)] });
  }
  const panels = [];
  for (let i = 0; i < count; i++) {
    const samples = rows.slice(4 * i, 4 * i + 5), a = samples[0].high, b = samples[4].high;
    const steep = Math.abs(a - b) / run > walkGrade || samples.some(({ high }, j) => high > a + (b - a) * j / 4 + 0.025);
    const deck = Math.max(...samples.map((row) => row.high)) + 0.055;
    panels.push({
      s0: i / count,
      s1: (i + 1) / count,
      steep,
      top: steep ? [deck, deck] : [a + 0.055, b + 0.055],
      bottom: [0, 1].map((j) => Math.min(...samples.map((row) => row.edge[j])) - 0.11)
    });
  }
  return { at, panels, run, foot: (i, side) => rows[4 * i].foot[side < 0 ? 0 : 1] };
}
function buildHillsideAccess({ beam, face, detail }, start, end, ground, near) {
  const layout = hillsideAccessLayout(start, end, ground);
  if (!layout) return;
  const { at, panels, run, foot } = layout;
  const point = (s, u, h) => {
    const [x, z] = at(s, u);
    return [x, h, z];
  };
  const trim = (points, color) => near ? near.push([points, color]) : face(points, color);
  function strip(s0, s1, y0, y1, half) {
    return [point(s0, -half, y0), point(s1, -half, y1), point(s1, half, y1), point(s0, half, y0)];
  }
  let prior;
  for (const [i, panel] of panels.entries()) {
    const { s0, s1, steep, top: [y0, y1], bottom: [left, right] } = panel;
    const upper = strip(s0, s1, y0, y1, halfWidth);
    const lower = strip(s0, s1, 0, 0, halfWidth);
    lower[0][1] = lower[1][1] = left;
    lower[2][1] = lower[3][1] = right;
    face(upper, steep ? tread : gravel);
    for (const j of [0, 2]) {
      const k = j + 1;
      face([lower[j], lower[k], upper[k], upper[j]], timber);
    }
    if (i === 0) face([lower[3], lower[0], upper[0], upper[3]], timber);
    if (i === panels.length - 1) face([lower[1], lower[2], upper[2], upper[1]], timber);
    if (prior && Math.abs(prior.top[1] - y0) > 1e-6) {
      const [a, b] = [prior.top[1], y0];
      face([point(s0, -halfWidth, a), point(s0, -halfWidth, b), point(s0, halfWidth, b), point(s0, halfWidth, a)], timber);
    }
    if (detail && steep) {
      const frac = 0.043 / run * (s1 - s0);
      const next = panels[i + 1];
      if (y0 > (prior?.top[1] ?? -Infinity) + 0.025) trim(strip(s0, s0 + frac, y0 + 6e-3, y0 + 6e-3, halfWidth - 0.07), nosing);
      if (y1 > (next?.top[0] ?? -Infinity) + 0.025) trim(strip(s1 - frac, s1, y1 + 6e-3, y1 + 6e-3, halfWidth - 0.07), nosing);
    }
    prior = panel;
  }
  const spans = Math.max(1, Math.ceil(panels.length * run / (detail ? 1.72 : 2.65)));
  for (const side of [-1, 1]) {
    const u = side * railOffset;
    let last, lastSection;
    for (let span = 0; span <= spans; span++) {
      const i = Math.round(span * panels.length / spans), s = i / panels.length;
      const y = Math.max(panels[i]?.top[0] ?? -Infinity, panels[i - 1]?.top[1] ?? -Infinity);
      const top = point(s, u, y + 1.02);
      beam(point(s, u, foot(i, side) - 0.11), point(s, u, y + 1.04), 0.075, steel2);
      if (last) beam(last, top, 0.066, steel2);
      last = top;
      if (detail) {
        const section = [
          point(s, u - 0.025, y + 0.495),
          point(s, u - 0.025, y + 0.545),
          point(s, u + 0.025, y + 0.545),
          point(s, u + 0.025, y + 0.495)
        ];
        if (lastSection) for (let k = 0; k < 4; k++) {
          const j = (k + 1) % 4;
          trim([lastSection[k], section[k], section[j], lastSection[j]], steel2);
        }
        lastSection = section;
      }
    }
  }
}

// laguna-broadcast.js
function approachYaw(path, station, origin, side) {
  const c = Math.cos(origin.yaw), s = Math.sin(origin.yaw);
  for (const lead of [72, 48, 28, 14]) {
    const sample = (station - lead) / path.step, index = Math.floor(sample), fraction = sample - index;
    const a = path.get(index), b = path.get(index + 1);
    const dx = a.x + (b.x - a.x) * fraction - origin.x, dz = a.z + (b.z - a.z) * fraction - origin.z;
    const forward = s * dx + c * dz - 0.29;
    if (!(forward > 5)) continue;
    const across = c * dx - s * dz + side * 0.8;
    const angle = Math.atan2(across, forward) * side;
    return side * Math.max(-0.45, Math.min(0.38, angle));
  }
  return 0;
}
function broadcastCamera({ box, beam, face, detail }, x, level, yaw = 0, track = false) {
  const charcoal = 2371126, steel4 = 8358286, body = 3753036, black = 1383973;
  const navy = 2638427, skin = 11897449, white3 = 15067358, red4 = 12072236;
  const c = Math.cos(yaw), s = Math.sin(yaw);
  const at = (u, h, v) => [x + c * u + s * (v - 0.29), level + h, 0.29 - s * u + c * (v - 0.29)];
  const part = (u, h, v, w, t, d, color) => {
    if (!yaw) {
      box(x + u, level + h, v, w, t, d, color);
      return;
    }
    const ring = (y) => [at(u - w / 2, y, v + d / 2), at(u + w / 2, y, v + d / 2), at(u + w / 2, y, v - d / 2), at(u - w / 2, y, v - d / 2)];
    const lower = ring(h - t / 2), upper = ring(h + t / 2);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face([lower[i], lower[j], upper[j], upper[i]], color);
    }
    face(upper, color);
    face(lower.reverse(), color);
  };
  const strut = (a, b, size2, color, round = false) => beam(at(...a), at(...b), size2, color, round);
  for (const [u, v] of [[-0.4, 0.16], [0.4, 0.16], [0, 0.92]]) {
    part(u, 0.028, v, 0.112, 0.056, 0.112, black);
    const joint = [u * 0.55, 0.617, 0.49 + (v - 0.49) * 0.55];
    strut([u, 0.049, v], joint, 0.046, steel4);
    strut(joint, [0, 1.254, 0.49], 0.069, charcoal);
    if (detail) {
      part(...joint, 0.086, 0.071, 0.085, black);
      strut([0, 0.412, 0.49], [u * 0.784, 0.302, 0.49 + (v - 0.49) * 0.784], 0.022, steel4);
    }
  }
  strut([0, 0.378, 0.49], [0, 1.25, 0.49], 0.043, body);
  strut([0, 1.212, 0.49], [0, 1.302, 0.49], 0.204, black, true);
  let start, tiltStart, tiltEnd;
  for (const side of [-1, 1]) {
    const footZ = -0.514 + side * 0.147;
    part(side * 0.139, 0.045, footZ + 0.043, 0.126, 0.09, 0.259, black);
    const knee = [side * 0.113, 0.459, -0.343 + side * 0.088];
    strut([side * 0.139, 0.076, footZ], knee, 0.116, charcoal);
    strut(knee, [side * 0.086, 0.914, -0.473], 0.149, charcoal);
  }
  if (detail) {
    const side = Math.sign(x) || 1;
    const wire = [[side * 0.33, 1.073, 0.255], [side * 0.396, 0.653, 0.202], [side * 0.432, 0.06, 0.157], [side * 0.432, 0.021, 0.638]];
    for (let i = 1; i < wire.length; i++) strut(wire[i - 1], wire[i], 0.022, black);
    beam(at(...wire[wire.length - 1]), [x + side * 0.298, level + 0.02, 1.106], 0.022, black);
    beam([x + side * 0.298, level + 0.02, 1.106], [x + side * 0.298, level + 0.199, 1.182], 0.022, black);
    const casePart = (u, h, v, w, t, d, color) => box(x + u, level + h, v, w, t, d, color);
    casePart(side * 0.298, 0.169, 1.337, 0.453, 0.338, 0.336, charcoal);
    casePart(side * 0.298, 0.292, 1.337, 0.466, 0.03, 0.346, steel4);
    casePart(side * 0.298, 0.358, 1.337, 0.132, 0.051, 0.047, black);
  }
  if (track) start = track();
  part(0, 1.306, 0.49, 0.262, 0.078, 0.38, steel4);
  if (track) tiltStart = track() - start;
  part(0, 1.51, 0.49, 0.423, 0.38, 0.93, body);
  strut([0, 1.51, 0.926], [0, 1.51, 1.07], 0.295, black, true);
  strut([0, 1.51, 1.061], [0, 1.51, 1.175], 0.327, charcoal, true);
  strut([0, 1.51, 1.169], [0, 1.51, 1.189], 0.273, 1652552, true);
  part(0, 1.73, 0.605, 0.18, 0.064, 0.122, red4);
  part(0, 1.537, -0.047, 0.219, 0.137, 0.158, black);
  part(0, 1.565, -0.122, 0.179, 0.099, 0.05, charcoal);
  for (const side of [-1, 1]) {
    strut([side * 0.102, 1.299, 0.41], [side * 0.263, 1.203, -0.012], 0.033, steel4);
    strut([side * 0.263, 1.203, -0.012], [side * 0.279, 1.204, -0.169], 0.05, black);
  }
  if (detail) {
    const opening = (v, w, h) => [at(-w, 1.51 + h, v), at(w, 1.51 + h, v), at(w, 1.51 - h, v), at(-w, 1.51 - h, v)];
    const rim = opening(1.317, 0.222, 0.182), inner = opening(1.149, 0.156, 0.157);
    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4, plate = [inner[i], inner[next], rim[next], rim[i]];
      face(plate, black);
      face([...plate].reverse(), charcoal);
      beam(rim[i], rim[next], 0.018, body);
    }
    strut([0, 1.51, 1.064], [0, 1.51, 1.081], 0.331, white3, true);
    for (const side2 of [-1, 1]) {
      for (let i = 0; i < 5; i++) part(side2 * 0.213, 1.526, 0.239 + i * 0.038, 0.012, 0.127, 0.016, black);
      part(side2 * 0.213, 1.492, 0.742, 0.016, 0.102, 0.26, white3);
      part(side2 * 0.222, 1.487, 0.752, 8e-3, 0.043, 0.193, red4);
    }
    part(0, 1.724, 0.345, 0.063, 0.075, 0.22, black);
    const side = Math.sign(x) || 1;
    strut([side * 0.2, 1.428, 0.057], [side * 0.33, 1.073, 0.255], 0.022, black);
  }
  if (track) tiltEnd = track() - start;
  const grips = [];
  for (const side of [-1, 1]) {
    strut([side * 0.183, 1.348, -0.359], [side * 0.266, 1.094, -0.322], 0.123, navy);
    const forearm = track && track() - start;
    strut([side * 0.266, 1.094, -0.322], [side * 0.277, 1.201, -0.109], 0.081, skin);
    const hand = track && track() - start;
    part(side * 0.277, 1.203, -0.109, 0.093, 0.099, 0.122, skin);
    if (track) grips.push({ forearm, hand, end: track() - start });
  }
  strut([0, 0.862, -0.479], [0, 1.338, -0.352], 0.327, navy);
  part(0, 1.345, -0.349, 0.419, 0.114, 0.258, navy);
  strut([0, 1.37, -0.355], [0, 1.486, -0.304], 0.141, skin);
  part(0, 1.551, -0.283, 0.202, 0.233, 0.209, skin);
  part(0, 1.661, -0.284, 0.231, 0.076, 0.238, charcoal);
  part(0, 1.634, -0.133, 0.216, 0.022, 0.127, charcoal);
  if (detail) {
    for (const side of [-1, 1]) {
      part(side * 0.113, 1.554, -0.296, 0.059, 0.115, 0.1, black);
      strut([side * 0.119, 1.563, -0.299], [side * 0.084, 1.707, -0.299], 0.026, black);
      strut([side * 0.14, 1.356, -0.493], [side * 0.095, 1.082, -0.591], 0.033, white3);
    }
    part(0, 1.705, -0.299, 0.182, 0.026, 0.028, black);
    strut([-0.119, 1.519, -0.262], [-0.052, 1.473, -0.15], 0.014, charcoal);
    part(-0.052, 1.473, -0.15, 0.03, 0.028, 0.036, black);
  }
  if (track) return { count: track() - start, level, tiltStart, tiltEnd, grips, yaw };
}

// laguna-camera-tracking.js
function makeBroadcastPan(station, length, origin, x, rest) {
  const c = Math.cos(origin.yaw), s = Math.sin(origin.yaw);
  const px2 = x + Math.sin(rest) * 0.2, pz2 = 0.29 + Math.cos(rest) * 0.2;
  let previous, serial, selected = -2, angle = 0, lastApplied = 0, session, tilt = 0, lastTilt = 0;
  function reset() {
    previous = void 0;
    selected = -2;
    angle = 0;
    lastApplied = 0;
    tilt = 0;
    lastTilt = 0;
    return 0;
  }
  function update(sim, visible, axisY) {
    const time = sim?.clock;
    if (!visible || !Number.isFinite(time) || sim.started === false || sim.finished || !(length > 0)) return reset();
    if (session !== sim || serial !== sim.resetSerial || time < previous) {
      reset();
      session = sim;
      serial = sim.resetSerial;
    }
    const dt = previous === void 0 ? 0 : Math.min(0.1, time - previous);
    if (previous !== void 0 && dt < 1 / 30) return lastApplied;
    previous = time;
    let best = Infinity, target = 0, chosen = -2, aim = 0;
    const rivals = sim.settings?.race ? sim.rivals : null;
    for (let slot = -1; slot < (rivals?.length ?? 0); slot++) {
      const driver = slot === -1 ? sim : rivals[slot];
      if (!driver || driver.finished || !(driver.speed > 1)) continue;
      const distance = slot === -1 ? driver.progress : driver.distance;
      const ahead = ((station - distance) % length + length) % length;
      if (!(ahead > 0 && ahead < 158)) continue;
      const road = driver.road;
      const wx = slot === -1 ? driver.x : road?.x + road?.rx * driver.side;
      const wz = slot === -1 ? driver.z : road?.z + road?.rz * driver.side;
      const dx = wx - origin.x, dz = wz - origin.z;
      const forward = s * dx + c * dz - pz2, across = c * dx - s * dz - px2;
      const range = forward * forward + across * across;
      if (!(forward > 3 && range < 165 * 165)) continue;
      const yaw = Math.atan2(across, forward) - rest;
      if (Math.abs(yaw) > 0.67) continue;
      const score = ahead + (slot === selected ? -14 : 0);
      if (score >= best) continue;
      best = score;
      chosen = slot;
      target = Math.max(-0.165, Math.min(0.165, yaw));
      const bodyY = road?.y - (road?.bank ?? 0) * (driver.side ?? 0) + 0.76;
      aim = Number.isFinite(bodyY) && Number.isFinite(axisY) ? Math.max(-0.153, Math.min(0.104, Math.atan2(bodyY - axisY, Math.sqrt(range)))) : 0;
    }
    selected = chosen;
    const speed = chosen === -2 ? 0.38 : 1.3;
    const response = chosen === -2 ? 4 : 10;
    const move = (target - angle) * -Math.expm1(-response * dt);
    angle += Math.max(-speed * dt, Math.min(speed * dt, move));
    const tiltStep = (aim - tilt) * -Math.expm1(-response * dt);
    tilt += Math.max(-0.65 * dt, Math.min(0.65 * dt, tiltStep));
    if (!aim && Math.abs(tilt) < 9e-4) tilt = 0;
    if (!tilt || Math.abs(tilt - lastTilt) > 85e-5) lastTilt = tilt;
    if (chosen === -2 && Math.abs(angle) < 9e-4) angle = 0;
    if (!angle || Math.abs(angle - lastApplied) > 85e-5) lastApplied = angle;
    return lastApplied;
  }
  return { px: px2, pz: pz2, update, get selected() {
    return selected;
  }, get tilt() {
    return lastTilt;
  } };
}
function attachBroadcastPan(mesh, pan, rig) {
  const { count, level, tiltStart, tiltEnd, grips, yaw } = rig;
  const axis = level + 1.51, fx = Math.sin(yaw), fz = Math.cos(yaw);
  const geometry = mesh.geometry, { position, normal } = geometry.attributes;
  const start = position.count - count, offset = start * 3;
  const positions = position.array.slice(offset), normals = normal.array.slice(offset);
  const weight = new Float32Array(count), pitch = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const t = Math.max(0, Math.min(1, (positions[i * 3 + 1] - level - 0.862) / 0.27));
    weight[i] = t * t * (3 - 2 * t);
    if (i >= tiltStart && i < tiltEnd) {
      pitch[i] = positions[i * 3 + 1] > level + 1.13 ? 1 : 0;
      if (!pitch[i]) weight[i] = 0;
    }
  }
  for (const { forearm, hand, end } of grips) {
    for (let i = forearm; i < hand; i++) {
      const v = (positions[i * 3] - pan.px) * fx + (positions[i * 3 + 2] - pan.pz) * fz;
      pitch[i] = v > -0.71 ? 1 : 0;
    }
    pitch.fill(1, hand, end);
  }
  geometry.computeBoundingSphere();
  geometry.boundingSphere.radius += 0.36;
  let applied = 0, appliedTilt = 0;
  return (sim, visible) => {
    const angle = pan.update(sim, visible, mesh.position.y + axis), tilt = pan.tilt;
    if (applied === angle && appliedTilt === tilt) return;
    applied = angle;
    appliedTilt = tilt;
    if (!angle && !tilt) {
      position.array.set(positions, offset);
      normal.array.set(normals, offset);
    }
    const cos = Math.cos(angle), sin = Math.sin(angle);
    const ct = Math.cos(tilt), st = Math.sin(tilt);
    for (let i = 0; (angle || tilt) && i < count; i++) {
      const t = weight[i], j = i * 3;
      const c = t === 1 ? cos : Math.cos(t * angle), s = t === 1 ? sin : Math.sin(t * angle);
      let x = positions[j] - pan.px, z = positions[j + 2] - pan.pz;
      let nx = normals[j], nz = normals[j + 2];
      if (pitch[i]) {
        const y = positions[j + 1] - axis, v = fx * x + fz * z, dv = (ct - 1) * v - st * y;
        const ny = normals[j + 1], nv = fx * nx + fz * nz, dn = (ct - 1) * nv - st * ny;
        x += fx * dv;
        z += fz * dv;
        nx += fx * dn;
        nz += fz * dn;
        position.array[offset + j + 1] = axis + ct * y + st * v;
        normal.array[offset + j + 1] = ct * ny + st * nv;
      }
      position.array[offset + j] = pan.px + c * x + s * z;
      position.array[offset + j + 2] = pan.pz - s * x + c * z;
      normal.array[offset + j] = c * nx + s * nz;
      normal.array[offset + j + 2] = -s * nx + c * nz;
    }
    for (const attribute of [position, normal]) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(offset, count * 3);
      attribute.needsUpdate = true;
    }
  };
}

// race-wind.js
var raceWindOptions = [
  ["calm", "\u9759\u98CE", 0, 0],
  ["head", "\u8D77\u70B9\u9006\u98CE 20 km/h", 20, Math.PI],
  ["tail", "\u8D77\u70B9\u987A\u98CE 20 km/h", 20, 0],
  ["left", "\u8D77\u70B9\u5DE6\u4FA7\u6765\u98CE 25 km/h", 25, Math.PI / 2],
  ["right", "\u8D77\u70B9\u53F3\u4FA7\u6765\u98CE 25 km/h", 25, -Math.PI / 2],
  ["gust", "\u9635\u98CE 18\u201345 km/h", 31.5, Math.PI / 3]
];
function windVector(wind, clock) {
  if (!wind || !Number.isFinite(clock)) return null;
  if (wind.at === clock) return wind;
  const gust = wind.id === "gust";
  const speed = wind.base + (gust ? 3.75 * (0.72 * Math.sin(clock * 0.79) + 0.28 * Math.sin(clock * 1.97)) : 0);
  const direction = wind.yaw + (gust ? 0.24 * Math.sin(clock * 0.57) : 0);
  wind.x = Math.sin(direction) * speed;
  wind.z = -Math.cos(direction) * speed;
  wind.at = clock;
  return wind;
}

// visual-race-wind.js
function visualWind(sample, wind, clock) {
  if (!wind) return null;
  if (sample.id !== wind.id || sample.base !== wind.base || sample.yaw !== wind.yaw) {
    sample.id = wind.id;
    sample.base = wind.base;
    sample.yaw = wind.yaw;
    sample.at = NaN;
  }
  return windVector(sample, clock);
}

// race-windsock.js
function windsockPose(out, wind, clock, yaw = 0) {
  const vector = windVector(wind, clock);
  const x = vector?.x ?? 0, z = vector?.z ?? 0, speed = Math.hypot(x, z);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  out.x = speed > 1e-6 ? (c * x - s * z) / speed : 1;
  out.z = speed > 1e-6 ? (s * x + c * z) / speed : 0;
  out.lift = Math.min(1, speed / 7.8);
  return out;
}
function bindWindsock(mesh, { first = 0, stop = mesh.geometry.attributes.position.count, clothStart = first, clothEnd = stop, hemStart = stop, mouth = 0, height = 0, length, yaw = 0, droop = () => 0, sway = () => 0, rate = 20, phase = 0, restorePractice = true }) {
  const geometry = mesh.geometry, { position, normal } = geometry.attributes;
  const from = 3 * first, to = 3 * stop, points = position.array.slice(from, to), normals = normal.array.slice(from, to);
  const rings = /* @__PURE__ */ new Map(), sections = [];
  for (let i = 0; i < points.length; i += 3) {
    const index = first + i / 3, u = points[i] - mouth;
    const t = index >= hemStart ? 1 : index < clothStart || index >= clothEnd ? 0 : Math.max(0, Math.min(1, u / length));
    const key = Math.round(t * 1e5);
    let ring = rings.get(key);
    if (!ring) {
      ring = { t, vertices: [], oy: height - droop(t), oz: sway(t) };
      rings.set(key, ring);
      sections.push(ring);
    }
    ring.vertices.push(i);
  }
  sections.sort((a, b) => a.t - b.t);
  const pose = {}, sample = {};
  let last, source, active = false;
  function publish() {
    for (const attr of [position, normal]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(from, to - from);
      attr.needsUpdate = true;
    }
    geometry.computeBoundingSphere();
    if (geometry.boundingBox) geometry.computeBoundingBox();
  }
  return function update(sim, distanceSquared = 0) {
    if (!mesh.visible) return;
    if (restorePractice && !sim?.settings?.race) {
      if (active) {
        position.array.set(points, from);
        normal.array.set(normals, from);
        publish();
        active = false;
      }
      return;
    }
    const wind = sim?.settings?.race ? sim.wind : null;
    const time = Number.isFinite(sim?.clock) ? sim.clock : 0;
    const stride = distanceSquared > 260 * 260 ? 4 : distanceSquared > 130 * 130 ? 2 : 1;
    const frame = wind ? Math.floor(time * rate) : 0;
    if (active && source === wind && (!wind || sample.id === wind.id && sample.yaw === wind.yaw && sample.base === wind.base) && frame >= last && frame - last < stride) return;
    active = true;
    last = frame;
    source = wind;
    const clock = frame / rate;
    if (wind) visualWind(sample, wind, clock);
    const delay = wind?.id === "gust" ? length / Math.max(3, wind.base) : 0;
    if (!delay) windsockPose(pose, wind ? sample : null, clock, yaw);
    let cx = 0, cz = 0, y = height, previous = 0;
    for (const ring of sections) {
      const { t, oy, oz, vertices } = ring;
      if (delay) windsockPose(pose, sample, Math.max(0, clock - t * delay), yaw);
      const { x: dx, z: dz, lift } = pose;
      if (t === 0) {
        cx = dx * mouth;
        cz = dz * mouth;
      }
      const a = (1 - lift) * 1.51 * (1 - Math.exp(-t * 14)) + 0.08 * lift * t + 0.06 * lift * t * Math.sin(8.3 * clock - 7 * t + phase);
      const b = 0.122 * lift * t * Math.sin(9.2 * clock - 6.3 * t + phase);
      const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
      const ds = (t - previous) * length;
      const fx = dx * cb - dz * sb, fz = dz * cb + dx * sb;
      cx += ds * ca * fx;
      cz += ds * ca * fz;
      y -= ds * sa;
      previous = t;
      for (const i of vertices) {
        const k = from + i, u = points[i] - mouth - length * t, v = points[i + 1] - oy, w = points[i + 2] - oz;
        const axis = u * ca + v * sa;
        position.array[k] = cx + fx * axis - fz * w;
        position.array[k + 1] = y + v * ca - u * sa;
        position.array[k + 2] = cz + fz * axis + fx * w;
        const nx = normals[i], ny = normals[i + 1], nz = normals[i + 2], na = nx * ca + ny * sa;
        normal.array[k] = fx * na - fz * nz;
        normal.array[k + 1] = ny * ca - nx * sa;
        normal.array[k + 2] = fz * na + fx * nz;
      }
    }
    publish();
  };
}
function buildLagunaSleeve({ beam, face, detail, vertexCount }) {
  const slices = detail ? 12 : 8, n = detail ? 15 : 5;
  const ring = (t, j) => {
    const angle = j * 2 * Math.PI / slices, r = 0.245 - 0.143 * t;
    return [0.33 + 2.04 * t, Math.cos(angle) * r, Math.sin(angle) * r];
  };
  for (let j = 0; j < slices; j++) {
    if (j % (slices / 4) === 0) beam([0, 0, 0], ring(0, j), 0.019, 7501690);
    beam(ring(0, j), ring(0, j + 1), 0.021, 3752262);
  }
  const clothStart = vertexCount();
  for (let j = 0; j < slices; j++) {
    for (let i = 0; i < n; i++) {
      const a = i / n, b = (i + 1) / n, white3 = Math.floor(i * 5 / n) % 2 === 1;
      const quad = [ring(a, j), ring(a, j + 1), ring(b, j + 1), ring(b, j)];
      face(quad, white3 ? 16118247 : 15356706);
      face([...quad].reverse(), white3 ? 13420215 : 12468772);
    }
  }
  return clothStart;
}

// laguna-detail.js
var steel3 = 8489354;
var cream = 14999501;
var ink2 = 2372154;
var red3 = 12137257;
var stone = 11379859;
var shirts = [3227208, 1396874, 15461862, 14593854, 12991528, 7968146];
function edge(path, station, side, setback) {
  const phase = station / path.step, i = Math.floor(phase), f = phase - i;
  const a = path.get(i), b = path.get(i + 1);
  const outer = (p) => side * (p.width + 5.52 - (side < 0 ? p.railInsetLeft : p.railInsetRight) + setback);
  const u = outer(a), v = outer(b);
  const x = (a.x + a.rx * u) * (1 - f) + (b.x + b.rx * v) * f, z = (a.z + a.rz * u) * (1 - f) + (b.z + b.rz * v) * f;
  return { x, z, yaw: -Math.atan2(a.rz * (1 - f) + b.rz * f, a.rx * (1 - f) + b.rx * f) };
}
function cameraDeck({ box, beam, face, detail, vertexCount }, side, ground, roof, angle, mast) {
  let level = -Infinity;
  for (const x2 of [-1.47, 1.47]) for (const z of [-1.72, 1.72]) level = Math.max(level, ground(x2, z));
  level += 2.5;
  for (const x2 of [-1.47, 1.47]) for (const z of [-1.72, 1.72]) {
    const base2 = ground(x2, z);
    box(x2, base2 + 0.02, z, 0.46, 0.36, 0.46, stone);
    beam([x2, base2, z], [x2, level + 2.38, z], 0.11, steel3);
    beam([x2, base2 + 0.25, z], [x2, level - 0.12, -z], 0.075, steel3);
    beam([x2, base2 + 0.25, z], [-x2, level - 0.12, z], 0.075, steel3);
  }
  box(0, level - 0.13, 0, 3.24, 0.26, 3.75, ink2);
  for (const s of [-1, 1]) {
    if (s === side) {
      box(s * 1.5, level + 0.9, 0.39, 0.07, 0.07, 2.7, steel3);
      beam([s * 1.5, level, -0.96], [s * 1.5, level + 0.9, -0.96], 0.066, steel3);
      box(s * 1.594, level - 0.07, -1.395, 0.16, 0.14, 0.85, steel3);
    } else box(s * 1.5, level + 0.9, 0, 0.07, 0.07, 3.48, steel3);
    box(0, level + 0.9, s * 1.73, 3.04, 0.07, 0.07, steel3);
    box(0, level + 0.43, s * 1.73, 3.04, 0.77, 0.054, cream);
    box(0, level + 0.22, s * 1.77, 3.04, 0.15, 0.043, red3);
  }
  const corners2 = [[-1.89, level + 2.39, 2.18], [1.89, level + 2.39, 2.18], [1.89, level + 2.39, -2.18], [-1.89, level + 2.39, -2.18]];
  for (let i = 0; i < 4; i++) {
    const a = corners2[i], b = corners2[(i + 1) % 4], tip = [0, level + 3.31, 0];
    face([a, b, tip], roof);
    face([b, a, tip], cream);
    beam(a, b, 0.17, roof);
    if (detail) beam(a, tip, 0.04, cream);
  }
  const x = side * 2.13, half = 0.57, entry = 1.87, join = -0.97, end = -1.82;
  const base = Math.max(...[-half, 0, half].flatMap((dx) => [entry, entry + 0.49].map((z) => ground(x + dx, z)))) + 0.08;
  const height = level - base, run = entry - join, steps = Math.max(8, Math.ceil(height / 0.205)), pitch = run / steps;
  let pit = base;
  for (const dx of [-half, half]) for (const z of [entry, entry + 0.49]) pit = Math.min(pit, ground(x + dx, z));
  box(x, (base + pit - 0.14) * 0.5, entry + 0.245, 2 * half, base - pit + 0.14, 0.55, stone);
  box(x, level - 0.09, (join + end) * 0.5, 2 * half, 0.18, join - end, steel3);
  const heel = x + side * (half - 0.06);
  for (const z of [join - 0.1, end + 0.1]) {
    const y = ground(heel, z);
    box(heel, y - 0.04, z, 0.32, 0.26, 0.32, stone);
    beam([heel, y, z], [heel, level - 0.085, z], 0.1, steel3);
  }
  for (const dx of [-half + 0.055, half - 0.055]) {
    const u = x + dx, y = (p) => base + height * p;
    beam([u, base - 0.08, entry], [u, level - 0.08, join], 0.13, steel3);
    beam([u, base + 1, entry], [u, level + 1, join], 0.071, steel3);
    if (detail) beam([u, base + 0.53, entry], [u, level + 0.53, join], 0.045, steel3);
    for (let i = 0; i <= steps; i += Math.max(1, Math.floor(steps / 4))) {
      const t = i / steps, z = entry - run * t;
      beam([u, y(t) - 0.09, z], [u, y(t) + 1, z], 0.066, steel3);
    }
  }
  for (let i = 0; i < steps; i++) {
    const y = base + height * (i + 1) / steps, z = entry - pitch * (i + 0.5);
    box(x, y - 0.045, z, 2 * half, 0.09, pitch + 8e-3, steel3);
    if (detail) box(x, y + 8e-3, z + pitch * 0.5 - 0.034, 2 * half - 0.15, 0.016, 0.044, cream);
  }
  for (const u of [x - half + 0.055, x + half - 0.055]) beam([u, level - 0.1, join], [u, level + 1, join], 0.066, steel3);
  for (const z of [join, end + 0.04]) beam([heel, level, z], [heel, level + 1, z], 0.066, steel3);
  beam([heel, level + 1, join], [heel, level + 1, end + 0.04], 0.071, steel3);
  beam([side * 1.5, level + 1, end + 0.04], [heel, level + 1, end + 0.04], 0.071, steel3);
  if (detail) {
    beam([heel, level + 0.53, join], [heel, level + 0.53, end + 0.04], 0.045, steel3);
    beam([side * 1.5, level + 0.53, end + 0.04], [heel, level + 0.53, end + 0.04], 0.045, steel3);
  }
  if (mast) {
    mast.h = level + 5.92;
    beam([mast.x, level + 2.37, mast.z], [mast.x, mast.h + 0.052, mast.z], 0.071, steel3, true);
    beam([mast.x, mast.h - 0.09, mast.z], [mast.x, mast.h + 0.09, mast.z], 0.117, ink2, true);
  }
  return broadcastCamera({ box, beam, face, detail }, -side * 0.8, level, angle, detail && vertexCount);
}
function hillside(kit, path, origin, ground, start, end, side, setback, access) {
  const { detail, face } = kit;
  const near = detail ? [] : null;
  const c = Math.cos(origin.yaw), s = Math.sin(origin.yaw);
  const local = (p) => {
    const dx = p.x - origin.x, dz = p.z - origin.z;
    return [c * dx - s * dz, s * dx + c * dz];
  };
  const aisle = access?.map(local);
  const at = (station, extra = 0) => {
    const [x, z] = local(edge(path, station, side, setback + extra));
    return [x, ground(x, z), z];
  };
  let seed = start * 7;
  const stations = [];
  const random = () => (seed = Math.imul(seed, 1664525) + 1013904223 >>> 0) / 4294967296;
  const n = Math.ceil((end - start) / 2.7);
  for (let i = 0; i <= n; i++) {
    const d = start + (end - start) * i / n;
    stations.push(at(d));
    if (i === n || random() < 0.29) continue;
    const crowd = 2 + Math.floor(3 * random());
    for (let j = 0; j < crowd; j++) {
      const station = d + 0.81 * (j % 2), extra = 0.84 + Math.floor(j / 2) * 0.99 + random() * 0.19;
      const height = 1.45 + 0.38 * random(), coat = shirts[Math.floor(random() * shirts.length)];
      if (!detail && j > 0) continue;
      const [u, , w] = at(station, extra);
      if (aisle && inHillsideAccess(u, w, ...aisle)) continue;
      const turn = origin.yaw - edge(path, station, side, setback).yaw;
      standingFan(face, near, ground, u, w, -side * Math.cos(turn), -side * Math.sin(turn), height, coat, seed);
    }
  }
  splitRail(kit, stations, side, ground);
  if (aisle) buildHillsideAccess(kit, aisle[0], aisle[1], ground, near);
  return near ? finishCrowd(face, near) : 0;
}
function addLagunaDetails(scene, path, settings = {}) {
  if (path.track.id !== "US9" || scene.userData.lagunaDetails) return;
  scene.userData.lagunaDetails = true;
  const detail = settings.quality > 0.8;
  const material = new MeshStandardMaterial({ vertexColors: true, roughness: settings.wet ? 0.53 : 0.83, metalness: 0.05 });
  const sites = [];
  for (const [name, station, side, setback, color] of [
    ["andretti", 535, 1, 7.4, cream],
    ["turn-six", 1911, -1, 7.4, 3230055],
    ["corkscrew-crest", 2446, 1, 6.1, cream],
    ["rainey", 2805, 1, 8.7, red3]
  ]) {
    const origin = edge(path, station, side, setback);
    reserveFootprint(scene, origin.x, origin.z, origin.yaw, 6.3, 5.1);
    const angle = approachYaw(path, station, origin, side);
    const pan = detail ? makeBroadcastPan(station, path.track.length, origin, -side * 0.8, angle) : null;
    const mast = name === "corkscrew-crest" || name === "turn-six" ? { x: side * 1.47, z: 1.72 } : null;
    sites.push({ name, origin, pan, mast, build: (kit, ground) => cameraDeck(kit, side, ground, color, angle, mast) });
  }
  for (const [name, start, end, side, setback] of [
    ["rahal-hillside", 2204, 2287, -1, 6.3],
    ["summit-hillside", 2342, 2424, -1, 6.8],
    ["corkscrew-hillside", 2529, 2581, -1, 5.2],
    ["rainey-hillside", 2824, 2874, 1, 6.5]
  ]) {
    const origin = edge(path, (start + end) / 2, side, setback);
    for (let d = start; d < end; d += 6) {
      const p = edge(path, d, side, setback + 1.12);
      reserveFootprint(scene, p.x, p.z, p.yaw, 3.1, 7.2);
    }
    let access;
    if (name === "corkscrew-hillside") {
      const { station, exitStation, near, far, width } = corkscrewAccess;
      const a = edge(path, station, side, setback + near), b = edge(path, exitStation, side, setback + far);
      access = [a, b];
      const dx = b.x - a.x, dz = b.z - a.z;
      reserveFootprint(scene, (a.x + b.x) / 2, (a.z + b.z) / 2, Math.atan2(dx, dz), width, Math.hypot(dx, dz));
    }
    sites.push({ name, origin, build: (kit, ground) => hillside(kit, path, origin, ground, start, end, side, setback, access) });
  }
  const previous = scene.userData.fitWoodlandRoots;
  scene.userData.fitWoodlandRoots = (surface, shade, water) => {
    delete scene.userData.fitWoodlandRoots;
    previous?.(surface, shade, water);
    const groups = [];
    for (const { name, origin: { x, z, yaw }, build, pan, mast } of sites) {
      const c = Math.cos(yaw), s = Math.sin(yaw), base = surface(x, z);
      const ground = (u, v) => surface(x + c * u + s * v, z - s * u + c * v) - base;
      let suffix;
      const mesh = detachedStructure(detail, material, (kit) => {
        suffix = build(kit, ground);
      });
      const follow = pan && suffix ? attachBroadcastPan(mesh, pan, suffix) : null;
      if (!pan && suffix) mesh.userData.crowdDetailIndices = suffix;
      mesh.name = "laguna-" + name;
      mesh.position.set(x, base, z);
      mesh.rotation.y = yaw;
      let sleeve, wind;
      if (mast) {
        let clothStart;
        sleeve = detachedStructure(detail, material, (kit) => {
          clothStart = buildLagunaSleeve(kit);
        });
        sleeve.name = mesh.name + "-windsock";
        sleeve.position.set(mast.x, mast.h, mast.z);
        sleeve.matrixAutoUpdate = false;
        sleeve.updateMatrix();
        mesh.add(sleeve);
        wind = bindWindsock(sleeve, { clothStart, mouth: 0.33, length: 2.04, yaw, phase: x * 0.017, rate: detail ? 20 : 10, restorePractice: false });
        wind(null);
      }
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      scene.add(mesh);
      groups.push({ mesh, follow, sleeve, wind });
    }
    const update = scene.userData.update, range = (detail ? 670 : 400) ** 2;
    scene.userData.update = (sim) => {
      update?.(sim);
      if (!Number.isFinite(sim?.x) || !Number.isFinite(sim?.z)) return;
      for (const { mesh, follow, sleeve, wind } of groups) {
        const distanceSquared = (sim.x - mesh.position.x) ** 2 + (sim.z - mesh.position.z) ** 2;
        mesh.visible = distanceSquared < range;
        follow?.(sim, distanceSquared < 192 * 192);
        if (sleeve) {
          sleeve.visible = distanceSquared < 350 * 350;
          if (sleeve.visible) wind(sim, distanceSquared);
        }
        if (mesh.visible) updateCrowd(mesh, distanceSquared);
      }
    };
  };
}

// laguna.js
var centerline2 = [
  0,
  0,
  0,
  -154,
  -17,
  -446,
  -326,
  -1898,
  -370,
  -2056,
  -424,
  -2209,
  -467,
  -2308,
  -547,
  -2449,
  -627,
  -2569,
  -849,
  -2876,
  -1057,
  -3155,
  -1109,
  -3219,
  -1420,
  -3609,
  -1613,
  -3850,
  -1688,
  -3929,
  -1752,
  -3971,
  -1807,
  -3992,
  -1864,
  -4005,
  -1926,
  -4007,
  -1992,
  -3995,
  -2063,
  -3969,
  -2133,
  -3922,
  -2195,
  -3859,
  -2246,
  -3791,
  -2284,
  -3726,
  -2304,
  -3659,
  -2307,
  -3594,
  -2303,
  -3533,
  -2284,
  -3474,
  -2260,
  -3417,
  -2228,
  -3370,
  -2182,
  -3333,
  -1913,
  -3141,
  -1832,
  -3076,
  -1688,
  -2947,
  -1579,
  -2836,
  -1454,
  -2692,
  -1341,
  -2542,
  -1294,
  -2472,
  -1253,
  -2413,
  -1153,
  -2232,
  -1020,
  -1962,
  -948,
  -1816,
  -926,
  -1762,
  -908,
  -1706,
  -898,
  -1648,
  -897,
  -1591,
  -905,
  -1534,
  -920,
  -1476,
  -942,
  -1420,
  -972,
  -1369,
  -1008,
  -1321,
  -1050,
  -1279,
  -1097,
  -1245,
  -1149,
  -1216,
  -2375,
  -697,
  -2659,
  -577,
  -2911,
  -471,
  -3031,
  -432,
  -3155,
  -415,
  -3257,
  -420,
  -3338,
  -437,
  -3404,
  -458,
  -3489,
  -505,
  -3553,
  -550,
  -3615,
  -613,
  -4386,
  -1501,
  -4473,
  -1609,
  -4546,
  -1709,
  -4663,
  -1893,
  -4748,
  -2046,
  -4831,
  -2220,
  -4926,
  -2461,
  -5269,
  -3380,
  -5363,
  -3631,
  -5456,
  -3881,
  -5532,
  -4086,
  -5553,
  -4142,
  -5580,
  -4196,
  -5611,
  -4246,
  -5647,
  -4291,
  -5689,
  -4331,
  -5733,
  -4366,
  -5781,
  -4397,
  -5834,
  -4424,
  -5889,
  -4445,
  -5947,
  -4459,
  -6007,
  -4465,
  -6064,
  -4462,
  -6119,
  -4456,
  -6174,
  -4445,
  -6228,
  -4428,
  -6283,
  -4411,
  -6337,
  -4387,
  -6387,
  -4360,
  -6435,
  -4333,
  -6479,
  -4304,
  -6535,
  -4263,
  -6627,
  -4182,
  -6883,
  -3939,
  -7587,
  -3191,
  -8159,
  -2623,
  -8248,
  -2534,
  -8385,
  -2391,
  -8584,
  -2183,
  -8683,
  -2078,
  -8791,
  -1968,
  -8816,
  -1930,
  -8836,
  -1890,
  -8849,
  -1846,
  -8851,
  -1802,
  -8846,
  -1758,
  -8791,
  -1380,
  -8738,
  -1074,
  -8718,
  -977,
  -8695,
  -897,
  -8669,
  -819,
  -8631,
  -715,
  -8597,
  -636,
  -8515,
  -466,
  -8415,
  -286,
  -8290,
  -96,
  -8159,
  89,
  -7983,
  327,
  -7846,
  517,
  -7740,
  680,
  -7553,
  967,
  -7423,
  1152,
  -7293,
  1319,
  -7060,
  1597,
  -6972,
  1708,
  -6908,
  1809,
  -6863,
  1902,
  -6804,
  2037,
  -6712,
  2290,
  -6665,
  2446,
  -6637,
  2510,
  -6604,
  2555,
  -6564,
  2592,
  -6513,
  2618,
  -6455,
  2622,
  -6398,
  2604,
  -6320,
  2559,
  -6257,
  2520,
  -6205,
  2497,
  -6151,
  2485,
  -6091,
  2488,
  -6034,
  2505,
  -5984,
  2534,
  -5872,
  2633,
  -5733,
  2778,
  -5624,
  2905,
  -5523,
  3050,
  -5448,
  3191,
  -5378,
  3308,
  -5291,
  3421,
  -5210,
  3508,
  -5080,
  3632,
  -4952,
  3732,
  -4851,
  3787,
  -4751,
  3824,
  -4634,
  3849,
  -4531,
  3861,
  -4428,
  3860,
  -4355,
  3850,
  -4283,
  3828,
  -4199,
  3791,
  -4140,
  3754,
  -4076,
  3691,
  -3777,
  3315,
  -3674,
  3179,
  -3296,
  2671,
  -3118,
  2432,
  -2963,
  2224,
  -2927,
  2179,
  -2886,
  2135,
  -2843,
  2096,
  -2792,
  2064,
  -2738,
  2040,
  -2681,
  2021,
  -2624,
  2011,
  -2565,
  2008,
  -2505,
  2015,
  -2451,
  2026,
  -2398,
  2046,
  -2343,
  2068,
  -1851,
  2310,
  -1147,
  2653,
  -880,
  2783,
  -580,
  2929,
  -320,
  3056,
  -278,
  3076,
  -223,
  3102,
  -166,
  3123,
  -138,
  3127,
  -107,
  3125,
  -80,
  3118,
  -51,
  3103,
  -26,
  3083,
  -6,
  3060,
  7,
  3036,
  16,
  3002,
  22,
  2952,
  19,
  2877,
  0,
  2491
];
function override(keys, origin) {
  const entry = 283.65;
  const corkscrew = [
    [2371, 283.31, 0.048],
    [2383, 283.77, 0.026],
    [2398, 283.96, 0],
    [2418, 283.82, -8e-3],
    [2441, entry, -5e-3],
    [2450, 283.49, -0.037],
    [2465, 282.4, -0.12],
    [2488, 279.09, -0.163],
    [2511, 275.2, -0.18],
    [2534, 271.25, -0.159],
    [2556, 268.06, -0.127],
    [2578.16, entry - 59 * 0.3048, -0.106],
    [2610, 262.44, -0.099],
    [2660, 257.34, -0.107],
    [2697, 253.29, -0.106],
    [2730, entry - 109 * 0.3048, -0.063],
    [2755, 249.31, -0.038],
    [2796, 247.77, -0.054]
  ].map(([station, height, grade]) => [station, height - origin, grade]);
  return [...keys.filter(([station]) => station < 2350), ...corkscrew, ...keys.filter(([station]) => station > 2830)];
}
function adjustStart(nodes) {
  nodes.splice(1, 2, new Vector3(0, 0, -12), new Vector3(-0.45, 0, -26), new Vector3(-1.95, 0, -40), new Vector3(-4.5, 0, -56));
}
var lagunaShoulder = 1.63;
var corkscrewPaint = [
  [2400, lagunaShoulder],
  [2424, 2.35],
  [2442, 2.8],
  [2460, 2.95],
  [2475, 3.2],
  [2490, 3.55],
  [2505, 3.3],
  [2520, 2.65],
  [2532, 2.3],
  [2544, lagunaShoulder]
];
var lagunaAprons = [
  [
    [390, lagunaShoulder],
    [402, 3.6],
    [414, 4.7],
    [426, 5.8],
    [438, 7.9],
    [444, 10.3],
    [450, 10.4],
    [462, 9.6],
    [474, 11.1],
    [486, 12.3],
    [492, 12.3],
    [498, 11.1],
    [504, 6.8],
    [510, lagunaShoulder]
  ],
  corkscrewPaint,
  [
    [3273, lagunaShoulder],
    [3276, 2.4],
    [3279, 4.8],
    [3282, 8.8],
    [3285, 9.2],
    [3288, 10.8],
    [3291, 10.8],
    [3294, 10.4],
    [3297, 9.2],
    [3300, 8.3],
    [3303, 5.8],
    [3306, 4.2],
    [3309, 3.2],
    [3312, 2.2],
    [3315, lagunaShoulder]
  ]
];
var yellowLip = { inner: 1.065, outer: 1.435, bevel: 0.115, height: 0.098 };
var lipBands = [yellowLip.inner, yellowLip.inner + yellowLip.bevel, yellowLip.outer - yellowLip.bevel, yellowLip.outer];
function markLagunaLips(get, step) {
  for (const [side, spans] of [
    [-1, [[449, 467], [513, 531], [1546, 1567], [1946, 1961], [2457, 2473], [2753, 2774], [3279, 3294]]],
    [1, [[786, 804], [1049, 1070], [2999, 3017]]]
  ]) for (const [start, end] of spans) {
    const first = Math.round(start / step), last = Math.round(end / step);
    for (let index = first + 1; index < last; index++) get(index).lip = side * yellowLip.height;
  }
}
function lagunaSeca(length) {
  const turns = [
    [1, "Crest", 226, -150, 180, 270],
    [2, "Andretti Hairpin", 490, -36, 430, 553],
    [3, "Turn 3", 790, 43, 753, 827],
    [4, "Turn 4", 1052, 63, 1003, 1097],
    [5, "Turn 5", 1550, -68, 1488, 1622],
    [6, "Turn 6", 1950, -29, 1928, 1976],
    [7, "Rahal Straight", 2368, 174, 2302, 2420],
    [8, "Corkscrew", 2465, -20, 2441, 2486],
    ["8A", "Corkscrew", 2511, 24, 2490, 2538],
    [9, "Rainey Curve", 2730, -68, 2658, 2792],
    [10, "Turn 10", 3e3, 43, 2953, 3045],
    [11, "Turn 11", 3288, -16, 3268, 3313]
  ];
  const widths = [[0, 7.3], [230, 6.6], [492, 7.4], [801, 6.4], [1110, 6.1], [1545, 6.7], [1950, 6.1], [2300, 6.4], [2465, 6.2], [2580, 6.1], [3e3, 6.4], [3288, 7.3], [length, 7.3]];
  const course = mappedCourse(length, { centerline: centerline2, elevations: elevations2, adjustStart, override, turns, widths });
  const bank = [
    [2340, 7e-3],
    [2380, 9e-3],
    [2420, 0],
    [2463, -0.033],
    [2475, -0.029],
    [2489, 0],
    [2515, 0.031],
    [2535, 0.024],
    [2567, 8e-3],
    [2601, 0]
  ];
  course.bankAt = (fraction, curve = 0) => {
    const d = fraction * length;
    if (d <= 2340 || d >= 2601) return;
    const upper = bank.findIndex(([station]) => station > d);
    const [a, start] = bank[upper - 1], [b, end] = bank[upper];
    const ramp = (t) => t * t * (3 - 2 * t);
    const camber = start + (end - start) * ramp((d - a) / (b - a));
    const weight = ramp(Math.min(1, (d - 2340) / 39, (2601 - d) / 34));
    return Math.max(-0.095, Math.min(0.095, 1.6 * curve)) * (1 - weight) + camber * weight;
  };
  course.addMonzaDetails = addLagunaDetails;
  return course;
}

// layouts.js
var layouts = `A01|\u6F6E\u6C50\u6E7E|Tidal Bay|4860|coast|300 500 670 500 796 463 840 390 797 331 663 334 541 383 473 366 457 310 498 272 668 237 773 140 738 73 631 61 460 127 307 106 224 56 108 91 58 179 75 240 197 272 266 314 232 375 128 400 116 471 160 500
A02|\u4E91\u810A\u5C71\u53E3|Alpine Crest|6210|hill|184 506 461 506 591 466 625 393 774 355 855 241 813 191 647 265 584 243 654 171 867 112 856 51 702 42 491 118 436 273 372 325 324 308 283 183 135 88 50 145 76 214 174 242 198 325 73 407 80 486
A03|\u8D64\u7802\u6D4B\u8BD5\u573A|Red Dunes|3180|desert|220 380 642 380 733 303 728 198 643 134 491 179 330 123 201 60 99 76 56 158 101 215 211 219 281 274 181 308 98 288 68 349 136 380
IT|\u8499\u624E|Monza|5793|park|
CN|\u4E0A\u6D77\u56FD\u9645\u8D5B\u8F66\u573A|Shanghai|5451|park|
BE|\u65AF\u5E15\xB7\u5F17\u6717\u79D1\u5C14\u5C1A|Spa|7004|hill|
JP|\u94C3\u9E7F\u56FD\u9645\u8D5B\u8F66\u573A|Suzuka|5807|park|
GB|\u94F6\u77F3|Silverstone|5891|park|
AT|\u7EA2\u725B\u73AF|Spielberg|4318|hill|
MC|\u6469\u7EB3\u54E5\xB7\u8499\u7279\u5361\u6D1B|Monte Carlo|3337|city|
DE|\u7EBD\u535A\u683C\u6797 GP|N\xFCrburg|5148|hill|
DE2|\u7EBD\u535A\u683C\u6797\u5317\u73AF|Nordschleife|20832|hill|
FR|\u52D2\u8292\xB7\u8428\u5C14\u7279|Le Mans|13626|park|
IT2|\u4F0A\u83AB\u62C9|Imola|4909|park|
BR|\u82F1\u7279\u62C9\u683C\u65AF|S\xE3o Paulo|4309|hill|
AU|\u963F\u5C14\u4F2F\u7279\u516C\u56ED|Melbourne|5278|park|
US|\u7F8E\u6D32\u8D5B\u9053|Austin|5514|hill|
BH|\u5DF4\u6797\xB7\u8428\u57FA\u5C14|Sakhir|5412|desert|
MY|\u96EA\u90A6|Sepang|5543|park|
NL|\u8D5E\u5FB7\u6C83\u7279|Zandvoort|4259|coast|
PT|\u6CE2\u5C14\u8482\u8292|Portim\xE3o|4653|hill|
ES|\u5DF4\u585E\u7F57\u90A3|Catalunya|4655|park|
CA|\u7EF4\u4F26\u7EBD\u592B|Montr\xE9al|4361|coast|
FR2|\u4FDD\u7F57\xB7\u91CC\u5361\u5C14|Le Castellet|5842|park|
DE3|\u970D\u6839\u6D77\u59C6|Hockenheim|4574|park|
HU|\u5308\u7259\u5229\u73AF|Budapest|4381|hill|
SG|\u65B0\u52A0\u5761\u6EE8\u6D77\u6E7E|Singapore|4928|city|
RU|\u7D22\u5951|Sochi|5848|city|
MX|\u58A8\u897F\u54E5\u57CE|Mexico City|4304|park|
AE|\u4E9A\u65AF\u7801\u5934|Yas Marina|5281|desert|
IT3|\u7A46\u6770\u7F57|Mugello|5245|hill|
TR|\u4F0A\u65AF\u5766\u5E03\u5C14\u516C\u56ED|Istanbul|5338|hill|
FR3|\u9A6C\u5C3C\u5E93\u5C14|Magny-Cours|4411|park|
PT2|\u57C3\u65AF\u6258\u91CC\u5C14|Estoril|4182.72|coast|
BR2|\u96C5\u5361\u96F7\u5E15\u74DC|Jacarepagu\xE1|5031|park|
SA|\u5409\u8FBE\u6EE8\u6D77|Jeddah|6175|coast|
US2|\u8FC8\u963F\u5BC6|Miami|5412|city|
QA|\u5362\u8D5B\u5C14|Lusail|5380|desert|
ES2|\u9A6C\u5FB7\u91CC|Madrid|5414|city|
AZ|\u5DF4\u5E93\u8857\u9053|Baku|6003|city|
US3|\u62C9\u65AF\u7EF4\u52A0\u65AF\u5927\u9053|Las Vegas|6201|city|
US4|\u5370\u7B2C\u5B89\u7EB3\u6CE2\u5229\u65AF GP|Indianapolis|4192|park|
AR|\u5E03\u5B9C\u8BFA\u65AF\u827E\u5229\u65AF|Buenos Aires|4322|park|
ZA|\u5361\u62C9\u7C73|Kyalami|4529|hill|
US5|\u6C83\u7279\u91D1\u65AF\u683C\u4F26|Watkins Glen|5430|hill|
US6|\u5370\u7B2C\u5B89\u7EB3\u6CE2\u5229\u65AF\u692D\u5706|Indianapolis 500 Oval|4023.36|park|
US7|\u4EE3\u6258\u7EB3\u56FD\u9645\u8D5B\u9053|Daytona International Speedway|4023.36|park|
US8|\u9A6C\u4E01\u65AF\u7EF4\u5C14\u77ED\u692D\u5706|Martinsville Speedway|846.514944|park|
US9|\u62C9\u53E4\u7EB3\u585E\u5361|Laguna Seca|3602|hill|
A04|\u9752\u5C9A\u73AF\u9053|Mistwood Park|2110|hill|-22 -44 2 -42 26 -35 46 -22 54 -5 50 12 37 21 20 20 5 16 -8 18 -19 30 -34 39 -50 34 -61 20 -65 8 -62 0 -58 -24 -45 -39`;
function startingGrid(knots) {
  const start = knots[0].clone().lerp(knots[1], 0.41);
  const stations = [0.41, 0.65, 0.82, 1].map((fraction) => knots[0].clone().lerp(knots[1], fraction));
  const lead = [0, 0.14, 0.28].map((fraction) => knots[0].clone().lerp(knots[1], fraction));
  return [...stations, ...knots.slice(2), ...lead].map((point) => point.sub(start));
}
function geometricCorners(points, length) {
  const distances = [0], candidates = [];
  for (let index = 1; index < points.length; index++) distances.push(distances.at(-1) + points[index].distanceTo(points[index - 1]));
  const scale = length / distances.at(-1);
  for (let index = 1; index < points.length - 1; index++) {
    const entry = points[index - 1], center = points[index], exit = points[index + 1];
    const cross = (center.x - entry.x) * (exit.z - center.z) - (center.z - entry.z) * (exit.x - center.x);
    const curve = 2 * cross / (entry.distanceTo(center) * exit.distanceTo(center) * entry.distanceTo(exit) * scale);
    if (Math.abs(curve) < 36e-4) continue;
    const radius = 1 / Math.abs(curve);
    const name = radius < 48 ? "\u6025\u5F2F" : radius < 110 ? "\u4E2D\u901F\u5F2F" : "\u9AD8\u901F\u5F2F";
    candidates.push({ name, distance: distances[index] * scale, radius, direction: curve > 0 ? "R" : "L", turn: 0 });
  }
  const selected = [];
  for (const candidate of candidates.sort((first, second) => first.radius - second.radius)) {
    if (selected.some((mark) => Math.abs(mark.distance - candidate.distance) < (candidate.direction === mark.direction ? 170 : 56))) continue;
    selected.push(candidate);
  }
  return selected.sort((first, second) => first.distance - second.distance);
}
function eifelLoop(length) {
  const course = nordschleife(length);
  const position = (name) => course.landmarks.find((mark) => mark.name === name).distance;
  const node = (name, height, grade) => [position(name), height, grade];
  const crest = (position("Galgenkopf") + position("Antoniusbuche")) * 0.5;
  const descent = position("Fuchsr\xF6hre") - position("Aremberg");
  const transition = (descent * 0.11 - 70) / (0.11 - 0.038 / 2);
  course.heightAt = gradedProfile([
    [0, 0, -0.018],
    node("Nordkehre", -6, -0.049),
    node("Hatzenbach", -38, -0.074),
    node("Hocheichen", -80, 0),
    node("Quiddelbacher H\xF6he", -54, 0.046),
    node("Flugplatz", -43, 0),
    node("Schwedenkreuz", -51, -0.016),
    node("Aremberg", -62, -0.038),
    [position("Aremberg") + transition, -62 - 0.074 * transition, -0.11],
    [position("Fuchsr\xF6hre") - transition, -132 + 0.055 * transition, -0.11],
    node("Fuchsr\xF6hre", -132, 0),
    node("Adenauer Forst", -97, 0),
    node("Metzgesfeld", -122, -0.046),
    node("Kallenhard", -166, -0.057),
    node("Wehrseifen", -227, -0.084),
    node("Breidscheid", -259, 0),
    node("Ex-M\xFChle", -232, 0.056),
    node("Lauda-Links", -221, 0.018),
    node("Bergwerk", -211, 0.036),
    node("Kesselchen", -137, 0.078),
    node("Mutkurve", -111, 0.079),
    node("Klostertal", -44, 0.052),
    node("Karussell", -15, 0.062),
    [position("Hohe Acht") - 300, 4, 0.018],
    [position("Hohe Acht") - 190, 15.8, 0.18],
    [position("Hohe Acht") - 100, 32, 0.18],
    node("Hohe Acht", 41, 0),
    node("Hedwigsh\xF6he", 26, -0.044),
    node("Wippermann", 10, -0.038),
    node("Eschbach", -13, -0.048),
    node("Br\xFCnnchen", -34, 0),
    node("Eiskurve", -23, 0),
    node("Pflanzgarten I", -54, -0.055),
    node("Pflanzgarten II", -67, 0),
    node("Schwalbenschwanz", -48, 0.018),
    node("Kleines Karussell", -43, 0.025),
    node("Galgenkopf", -34, 0.021),
    [crest, 15, 0],
    node("Antoniusbuche", -6, -0.044),
    node("Tiergarten", -21, 0),
    node("Hohenrain", 1.7, 0.012),
    [length, 0, -0.018]
  ]);
  const bowl = position("Karussell"), smallBowl = position("Kleines Karussell");
  course.bankAt = bankProfile([[bowl - 116, bowl - 26, bowl + 27, bowl + 110, -17], [smallBowl - 97, smallBowl - 17, smallBowl + 18, smallBowl + 85, -10]], length);
  return course;
}
function hillsideCourse(course, first, last, stations) {
  easeBends(course.points, course.landmarks[first - 1].entry - 45, course.landmarks[last - 1].exit + 45);
  course.heightAt = gradedProfile(stations);
  return course;
}
function brickyard(length) {
  const mile = 1609.344, straight = mile * 5 / 8, chute = mile / 8, radius = mile / (2 * Math.PI);
  const approach = [straight / 2, chute, straight, chute];
  const { points, landmarks } = traceTurns(approach.map((run, index) => [run, radius, -90, ["Southwest", "Southeast", "Northeast", "Northwest"][index]]), straight / 2);
  const narrow = 50 * 0.3048 / 2, wide = 60 * 0.3048 / 2;
  const widths = [[0, narrow]], ramps = [];
  for (const { entry, exit } of landmarks) {
    widths.push([(entry - 75) / length, narrow], [(entry + 35) / length, wide], [(exit - 35) / length, wide], [(exit + 75) / length, narrow]);
    ramps.push([entry - 86, entry + 68, exit - 68, exit + 86, -9.2]);
  }
  widths.push([1, narrow]);
  const bank = bankProfile(ramps, length);
  return { points, landmarks, oval: true, heightAt: () => 0, width: narrow, widthAt: profile(widths), bankAt: (fraction) => bank(fraction, 0) ?? 0 };
}
function daytona(length) {
  const front = 3800 * 0.3048, back = 3e3 * 0.3048, bend = (length - front - back) / 2;
  const crown = 250, chute = front / 2 - crown;
  let lower = 0.2, upper = 0.5;
  for (let iteration = 0; iteration < 48; iteration++) {
    const angle = (lower + upper) / 2;
    const projected = (crown / angle - bend / (Math.PI - angle)) * Math.sin(angle) + chute * Math.cos(angle);
    if (projected > back / 2) lower = angle;
    else upper = angle;
  }
  const sweep = lower * 180 / Math.PI, radius = bend / (Math.PI - lower), quarter = (sweep - 180) / 2;
  const { points, landmarks } = trace([
    [crown / lower, -sweep],
    [chute],
    [radius, quarter, 1, "West Banking"],
    [radius, quarter, 2, "Backstretch Entry"],
    [back],
    [radius, quarter, 3, "East Banking"],
    [radius, quarter, 4, "Tri-Oval Approach"],
    [chute],
    [crown / lower, -sweep],
    [0]
  ]);
  const bank = profile([[0, 18], [180 / length, 18], [450 / length, 4], [680 / length, 31], [1430 / length, 31], [1680 / length, 3], [1, 3]]);
  const bankAt = (fraction) => -Math.tan(bank(Math.abs(fraction - Math.round(fraction))) * Math.PI / 180);
  const width = 20 * 0.3048;
  return { points, landmarks, oval: true, width, widthAt: () => width, bankAt, heightAt: (fraction) => -width * (bankAt(fraction) - bankAt(0)) };
}
function martinsville(length) {
  const straight = 800 * 0.3048, radius = (length - 2 * straight) / (2 * Math.PI);
  const width = 27.5 * 0.3048;
  const { points, landmarks } = trace([
    [straight / 2],
    [radius, -90, 1, "Turn 1"],
    [radius, -90, 2, "Backstretch Entry"],
    [straight],
    [radius, -90, 3, "Turn 3"],
    [radius, -90, 4, "Frontstretch Entry"],
    [straight / 2]
  ]);
  const ramp = profile([[0, 0], [(straight / 2 - 34) / length, 0], [(straight / 2 + 32) / length, 12], [1, 12]]);
  const bankAt = (fraction) => -Math.tan(ramp(Math.abs(fraction - Math.round(fraction * 2) / 2)) * Math.PI / 180);
  return { points, landmarks, oval: true, width, widthAt: () => width, straight, bankAt, heightAt: (fraction) => -width * bankAt(fraction) };
}
var custom = {
  ...venues,
  US9: lagunaSeca,
  US8: martinsville,
  US6: brickyard,
  US7: daytona,
  DE3: (length) => {
    const course = venues.DE3();
    hillsideCourse(course, 14, 17, [
      [0, 0, 1e-3],
      [330, 0.58, 2e-3],
      [590, 0.87, 0],
      [860, -0.34, -7e-3],
      [1100, -1.2, 0],
      [1490, -0.19, 4e-3],
      [1740, 1.05, 5e-3],
      [course.landmarks[5].distance, 1.8, 0],
      [2140, 0.24, -0.012],
      [2470, -2.5, 0],
      [2780, -1.88, 3e-3],
      [3190, -0.75, 2e-3],
      [3670, 0.3, 0],
      [3900, -0.21, -3e-3],
      [4210, -0.9, 0],
      [4400, -0.41, 3e-3],
      [4574, 0, 1e-3]
    ]);
    const widths = [8.6, 8.2, 8.2, 8.4, 8.8, 6, 7.5, 7.4, 7.3, 7.4, 7.5, 7, 6.5, 7.4, 7.7, 7.6, 9];
    const bends = course.landmarks.map((mark, index) => [mark.distance / length, widths[index]]);
    course.widthAt = profile([[0, 9], ...bends, [1, 9]]);
    course.width = 9;
    return course;
  },
  DE: () => hillsideCourse(venues.DE(), 8, 9, [
    [0, 0, -0.024],
    [290, -6.5, -0.018],
    [510, -8.6, 0],
    [900, -2.1, 0],
    [1230, -8.1, -0.032],
    [1580, -20.1, -0.038],
    [1850, -32.1, -0.051],
    [2070, -40, 0],
    [2330, -33.6, 0.04],
    [2630, -21.3, 0.036],
    [3060, -11, 0.027],
    [3370, -3.1, 0.03],
    [3770, 6.3, 0],
    [4070, 1.5, -0.023],
    [4300, -1.8, 0],
    [4610, 6, 0.027],
    [4770, 9, 0],
    [5148, 0, -0.024]
  ]),
  IT2: () => hillsideCourse(venues.IT2(), 11, 13, [
    [0, 0, -3e-3],
    [405, -2.6, -8e-3],
    [746, -4.2, 0],
    [1110, -3.1, 6e-3],
    [1490, -0.13, 6e-3],
    [1700, 1.6, 0.023],
    [1870, 10.6, 0.065],
    [2080, 23.1, 0.046],
    [2200, 26.1, 0],
    [2460, 22.6, -0.035],
    [2770, 8.4, -0.043],
    [2980, 2.4, 0],
    [3130, 6, 0.049],
    [3350, 19.1, 0.05],
    [3520, 23.2, 0],
    [3750, 20.1, -0.033],
    [4060, 5, -0.052],
    [4300, -2.6, 0],
    [4650, -0.64, 6e-3],
    [4909, 0, -3e-3]
  ]),
  IT: monza,
  JP: suzuka,
  CN: shanghai,
  BE: spa,
  FR: leMans,
  DE2: eifelLoop,
  MC: monteCarlo,
  GB: silverstone,
  AT: spielberg,
  US: austin,
  BR: interlagos,
  BH: sakhir,
  AZ: baku,
  CA: montreal,
  HU: budapest,
  MY: sepang,
  ES: catalunya,
  AE: yasMarina,
  AU: melbourne,
  SG: marinaBay,
  MX: rodriguez
};
var banking = {
  CN: [[2990, 3120, 3240, 3370, 10]],
  US4: [[3300, 3480, 3750, 3920, 9.2]],
  US5: [[3297, 3354, 3432, 3480, 0], [4206, 4257, 4383, 4434, 0]],
  ES2: [[2520, 2760, 3090, 3280, Math.atan(0.24) * 180 / Math.PI]],
  SA: [[2570, 2700, 2800, 2930, -12]],
  AE: [[3060, 3210, 3360, 3490, -5]]
};
var originals = {
  // The Drive Sim outline starts on its long northern tangent here.
  A04: {
    heightAt: profile([[0, 0], [0.06, 0.3], [0.17, 4.6], [0.26, 7.2], [0.39, 2.8], [0.51, -2.4], [0.61, -0.9], [0.69, 1.6], [0.81, -3.6], [0.93, -0.5], [1, 0]]),
    widthAt: profile([[0, 7.4], [0.105, 7.4], [0.24, 6.3], [0.33, 6.55], [0.46, 5.95], [0.59, 6.25], [0.73, 6.13], [0.9, 6.8], [1, 7.4]])
  },
  A01: {
    heightAt: profile([[0, 0], [0.093, -1.71], [0.151, 0.45], [0.249, 1.81], [0.349, 6.91], [0.421, 1.04], [0.55, 4.6], [0.719, -1.8], [0.84, 0.94], [1, 0]]),
    widthAt: profile([[0, 7.61], [0.072, 7.42], [0.143, 7.83], [0.28, 6.28], [0.324, 6.53], [0.432, 7.19], [0.551, 6.06], [0.701, 6.62], [0.802, 7.71], [0.889, 6.47], [1, 7.61]])
  },
  A02: {
    heightAt: profile([[0, 0], [0.111, 14], [0.214, 5.6], [0.32, 36.5], [0.396, 46.3], [0.51, 19.2], [0.639, -4.2], [0.775, -27.8], [0.849, -13.3], [1, 0]]),
    widthAt: profile([[0, 7.23], [0.094, 6.21], [0.204, 5.49], [0.311, 6.87], [0.435, 5.41], [0.531, 5.7], [0.654, 6.23], [0.738, 5.24], [0.85, 6.18], [0.941, 6.53], [1, 7.23]])
  },
  A03: {
    heightAt: profile([[0, 0], [0.162, 2.29], [0.29, 1.18], [0.373, 5.01], [0.573, -0.88], [0.69, 1.4], [0.794, -1.17], [1, 0]]),
    widthAt: profile([[0, 8.24], [0.146, 7.53], [0.341, 6.4], [0.468, 7.01], [0.598, 7.59], [0.725, 7.31], [0.768, 6.78], [0.838, 7.65], [1, 8.24]])
  }
};
function bankProfile(ranges, length) {
  return (fraction, curve = 0) => {
    const station = fraction * length;
    for (const [start, entry, exit, end, angle] of ranges) {
      if (station < start || station > end) continue;
      const ramp = Math.min(1, (station - start) / (entry - start), (end - station) / (end - exit));
      const weight = (1 - Math.cos(Math.PI * ramp)) * 0.5;
      const base = Math.max(-0.095, Math.min(0.095, curve * 1.6));
      return base + (Math.tan(angle * Math.PI / 180) - base) * weight;
    }
  };
}
function makeTrack(line, index) {
  const [id, title, name, meters, region, coords] = line.split("|");
  const length = Number(meters), city = region === "city", desert = region === "desert";
  const bankAt = banking[id] ? bankProfile(banking[id], length) : void 0;
  if (custom[id]) {
    const course = custom[id](length);
    if (id === "NL") {
      const hairpin = course.landmarks[2], final = course.landmarks[13];
      course.bankAt = bankProfile([
        [hairpin.entry - 90, hairpin.entry + 24, hairpin.exit - 22, hairpin.exit + 90, -18],
        [final.entry - 78, final.entry + 55, final.exit - 48, final.exit + 90, 18]
      ], length);
    }
    return { id, index, title, name, region, city, desert, length, original: false, bankAt, ...course };
  }
  const raw = coords.split(" ").map(Number), knots = [];
  for (let offset = 0; offset < raw.length; offset += 2) knots.push(new Vector3(raw[offset] - raw[0], 0, raw[offset + 1] - raw[1]));
  const nodes = startingGrid(knots);
  const path = new CatmullRomCurve3(nodes, true);
  const points = path.getPoints(nodes.length * 10);
  return { id, index, title, name, region, city, desert, length, points, original: true, width: 7.1, ...originals[id], landmarks: geometricCorners(points, length) };
}
var trackIndices = /* @__PURE__ */ new Map();
var tracks = [];
for (const [index, line] of layouts.split("\n").entries()) {
  let store = function(value) {
    Object.defineProperty(tracks, index, { value, writable: true, enumerable: true, configurable: true });
    return value;
  };
  trackIndices.set(line.slice(0, line.indexOf("|")), index);
  Object.defineProperty(tracks, index, {
    enumerable: true,
    configurable: true,
    get() {
      return store(makeTrack(line, index));
    },
    set: store
  });
}

// dimensions.js
var bodyDimensions = {
  3: [4.394, 2.134, 0.94, 2.875],
  5: [4.42, 2.146, 1.04, 2.743],
  6: [5.1, 2, 1.055, 3.15],
  7: [5.1, 2, 1.06, 3.148],
  8: [4.9, 2, 1.15, 3.1],
  9: [5, 2, 1.18, 3.045],
  10: [4.65, 1.9, 1.05, 3],
  11: [4.782, 1.994, 1.003, 2.662],
  12: [4.12, 1.98, 0.94, 2.3],
  13: [4.064, 1.778, 1.029, 2.413],
  14: [4.185, 1.81, 1, 2.4],
  15: [4.619, 2.05, 1.251, 2.507],
  16: [4.746, 2.049, 1.238, 2.63],
  17: [5.02, 2.04, 1.308, 2.917],
  18: [4.565, 2.05, 1.175, 2.66],
  19: [4.551, 2.05, 1.165, 2.62],
  20: [4.832, 2.036, 1.363, 2.817],
  21: [4.688, 2.05, 1.17, 2.723],
  22: [4.94, 2.05, 1.33, 2.72],
  23: [4.5, 1.965, 1.07, 2.77],
  24: [4.756, 2.01, 1.261, 2.72],
  25: [4.744, 1.958, 1.195, 2.67],
  26: [4.845, 2.03, 1.21, 2.7],
  27: [4.864, 2.038, 1.212, 2.711],
  28: [4.702, 1.992, 1.116, 2.65],
  29: [4.643, 1.94, 1.167, 2.73],
  30: [4.605, 2.036, 1.169, 2.795],
  31: [4.287, 1.82, 1.14, 2.718],
  32: [4.75, 1.986, 1.208, 2.745],
  35: [4.947, 2.033, 1.16, 2.779],
  36: [4.69, 1.895, 1.37, 2.78],
  37: [4.38, 1.865, 1.29, 2.47],
  38: [4.43, 1.81, 1.16, 2.53],
  39: [3.915, 1.735, 1.23, 2.31],
  40: [4.225, 1.875, 1.455, 2.63],
  41: [4.415, 1.8, 1.39, 2.535],
  42: [4.24, 1.86, 1.344, 2.224],
  43: [3.9, 1.77, 1.36, 2.48],
  44: [4.794, 1.903, 1.433, 2.857],
  45: [4.995, 1.951, 1.487, 2.929],
  46: [4.949, 1.883, 1.435, 2.947],
  47: [5.115, 1.97, 1.465, 3],
  48: [4.968, 1.998, 1.378, 2.9],
  49: [5.021, 1.987, 1.431, 2.96],
  50: [4.888, 2.23, 1.15, 2.853],
  51: [4.715, 1.94, 1.585, 3],
  52: [5.112, 2.016, 1.638, 3.003],
  53: [4.932, 1.995, 1.648, 2.895],
  54: [4.97, 2.047, 1.814, 2.997],
  55: [4.595, 1.89, 1.405, 2.735],
  56: [4.287, 1.789, 1.478, 2.627],
  57: [3.876, 1.744, 1.452, 2.495],
  58: [4.109, 1.694, 1.537, 2.53],
  59: [4.635, 1.78, 1.435, 2.7]
};
function dimensions(profile2) {
  const values = bodyDimensions[profile2.id];
  if (values) {
    const [length, width, height, base] = values;
    Object.assign(profile2, { length, width, height, base });
  }
  return profile2;
}

// wheelFitment.js
var raceFitments = {
  6: { rim: { inch: [18, 18], breadth: [12.5, 14] }, tyres: [[290, 710], [340, 710]] },
  7: { rim: { inch: [18, 18], breadth: [12.5, 14] }, tyres: [[290, 710], [340, 710]] },
  8: { rim: { inch: [18, 18], breadth: [12.5, 14] }, tyres: [[290, 710], [340, 710]] },
  9: { rim: { inch: [18, 18], breadth: [13, 13] }, tyres: [[310, 710]] },
  15: { rim: { inch: [18, 18], breadth: [12.5, 13.5] }, tyres: [[300, 680, 0, 1679], [310, 710, 0, 1669]] },
  17: { rim: { inch: [18, 18], breadth: [12.5, 13] }, tyres: [[315, 680], [325, 705]] },
  20: { rim: { inch: [18, 18], breadth: [13, 13] }, tyres: [[330, 710, 0, 1690], [330, 710, 0, 1700]] },
  40: { rim: { inch: [18, 18], breadth: [8, 8] }, tyres: [[225, 650, 0, 1590]] },
  41: { rim: { inch: [18, 18], breadth: [8, 8] }, tyres: [[225, 650]] },
  43: { rim: { inch: [17, 17], breadth: [9, 9] }, tyres: [[250, 620, 0, 1470]] }
};
var tyres = {
  0: [[285, 35, 20], [325, 30, 21]],
  1: [[360, 720], [455, 720]],
  2: [[360, 720], [455, 720]],
  3: [[310, 620, 0, 1824], [457, 660, 0, 1670]],
  4: [[378, 670], [462, 670]],
  5: [[255, 610, 0, 1730], [516, 670, 0, 1630]],
  10: [[310, 710]],
  11: [[300, 680], [360, 710]],
  12: [[265, 640], [380, 685]],
  13: [[245, 650], [335, 680]],
  14: [[285, 640], [335, 670]],
  16: [[325, 680], [325, 705]],
  18: [[305, 680], [325, 705]],
  19: [[305, 680], [325, 705]],
  21: [[305, 680], [325, 705]],
  22: [[315, 680], [325, 705]],
  42: [[256, 661, 0, 1554]],
  46: [[275, 35, 19], [305, 30, 19]],
  52: [[285, 45, 21, 1694.18], [315, 40, 21, 1709.42]],
  53: [[285, 40, 22], [315, 35, 22]],
  54: [[285, 40, 23, 1714.5], [305, 35, 23, 1722.12]],
  55: [[265, 30, 19]],
  58: [[185, 55, 16, 1475.74], [185, 55, 16, 1465.58]],
  59: [[225, 40, 18, 1531.62], [225, 40, 18, 1549.4]]
};
function fitWheels(profile2) {
  const pair = raceFitments[profile2.id]?.tyres ?? tyres[profile2.id];
  if (!pair || profile2.wheels) return;
  const [front, rear = front] = pair;
  profile2.wheels = [front, rear].map(([width, section, rim, track]) => {
    const radius = rim ? rim * 0.0127 + width * section / 1e5 : section / 2e3;
    const inset = profile2.type === "F" ? 0 : 50;
    return [track ? track / 1e3 : profile2.width - (width + inset) / 1e3, width / 1e3, radius];
  });
}

// catalog.js
var specs = {
  X: ["\u6982\u5FF5\u8F66", 1.29, 0.69, 0.68, 2.8, 4.9, 2.23, 1.31],
  F: ["\u65B9\u7A0B\u5F0F", 1.76, 1.32, 4.8, 3.57, 5.52, 2, 0.98],
  P: ["\u8010\u529B\u539F\u578B", 1.62, 1.04, 3.24, 3.1, 5.02, 2, 1.07],
  G: ["GT \u8D5B\u8F66", 1.54, 0.96, 2.24, 2.68, 4.66, 2.02, 1.22],
  H: ["\u8D85\u7EA7\u8DD1\u8F66", 1.36, 0.71, 1.25, 2.77, 4.76, 2.02, 1.14],
  S: ["\u8FD0\u52A8\u8DD1\u8F66", 1.16, 0.69, 0.42, 2.62, 4.52, 1.91, 1.29],
  R: ["\u62C9\u529B\u8D5B\u8F66", 1.32, 0.87, 0.91, 2.55, 4.13, 1.86, 1.46],
  D: ["\u8FD0\u52A8\u8F7F\u8F66", 1.08, 0.68, 0.11, 2.91, 4.89, 1.93, 1.44],
  E: ["\u7535\u52A8\u8F66", 1.15, 0.58, 0.3, 2.94, 4.94, 1.98, 1.41],
  U: ["\u9AD8\u6027\u80FD SUV", 1.01, 0.94, 0.1, 3, 5.02, 2.02, 1.69],
  C: ["\u7ECF\u5178\u8D5B\u8F66", 1.12, 0.8, 0.65, 2.4, 4.32, 1.86, 1.1],
  B: ["\u516C\u8DEF\u5C0F\u8F66", 0.96, 0.67, 0.02, 2.55, 4.12, 1.77, 1.48]
};
var data = `Apex|VOLT R|X 620 1420 328 RWD 8 8500 ee351b
Red Bull|RB19|F 1030 798 350 RWD 6 12500 173985
Ferrari|SF-24|F 1010 801 347 RWD 6 12300 df1820
McLaren|MP4/4|F 685 540 333 RWD 6 12300 ef5539
Mercedes-AMG|W11|F 1020 746 351 RWD 6 12400 16bbab
Lotus|Type 79|F 475 575 305 RWD 8 10600 202228
Ferrari|499P|P 680 1030 340 AWD 6 8100 ed2314
Porsche|963|P 680 1045 339 RWD 8 8000 edeff2
Toyota|GR010 Hybrid|P 680 1040 335 AWD 6 7800 df2623
Peugeot|9X8|P 680 1050 332 AWD 6 8200 565f68
Audi|R18 e-tron|P 789 875 336 AWD 6 5500 acb3bc
Mazda|787B|P 700 830 342 RWD 4 9000 ff580d
Porsche|917 K|C 600 805 355 RWD 12 8400 79d5e9
Ford|GT40 Mk II|C 492 1217 330 RWD 8 6500 2064b3
Ferrari|330 P4|C 456 792 320 RWD 12 8200 c51b13
Porsche|911 GT3 R|G 565 1250 296 RWD 6 9250 dfedde
Mercedes-AMG|GT3 Evo|G 550 1285 300 RWD 8 7600 a3acb6
BMW|M4 GT3|G 590 1300 305 RWD 6 7350 1436c8
Ferrari|296 GT3|G 600 1250 300 RWD 6 7500 de1c12
Lamborghini|Hurac\xE1n GT3|G 580 1270 304 RWD 10 8500 75ce13
Nissan|GT-R GT3|G 551 1285 300 RWD 6 7200 ece6dc
Chevrolet|Corvette Z06 GT3|G 550 1260 299 RWD 8 8400 f7bd07
Ford|Mustang GT3|G 575 1310 297 RWD 8 7850 1156ae
Aston Martin|Valkyrie|H 1055 1270 355 RWD 12 11100 096452
Mercedes-AMG|ONE|H 1063 1695 352 AWD 6 11000 9aa9bd
McLaren|Senna|H 800 1374 335 RWD 8 8500 ec7612
Koenigsegg|Jesko Absolut|H 1622 1390 480 RWD 8 8500 869298
Bugatti|Chiron Super Sport|H 1600 1995 440 AWD 16 7100 1253cf
Ferrari|LaFerrari|H 963 1585 350 RWD 12 9250 f42817
Porsche|918 Spyder|H 887 1674 345 AWD 8 9150 bac5ce
Pagani|Huayra BC|H 764 1218 370 RWD 12 6800 355167
McLaren|F1|H 627 1138 386 RWD 12 7500 bbc1cb
Rimac|Nevera|H 1914 2150 412 AWD 0 18000 135ba4
Porsche|911 GT3 RS|S 525 1450 296 RWD 6 9000 d6e5ed
Ferrari|458 Italia|S 570 1485 325 RWD 8 9000 f12312
Lamborghini|Revuelto|H 1015 2000 350 AWD 12 9500 f07905
Nissan|GT-R Nismo|S 600 1720 315 AWD 6 7100 ecf2ee
Toyota|GR Supra|S 387 1542 250 RWD 6 7000 d33024
Honda|NSX-R|S 280 1270 280 RWD 6 8450 faf9ee
Mazda|MX-5|S 184 1074 219 RWD 4 7500 b72429
Toyota|GR Yaris Rally1|R 500 1260 201 AWD 4 8500 ebebee
Subaru|Impreza WRC|R 305 1230 214 AWD 4 7900 0b42be
Audi|Quattro S1|R 510 1090 227 AWD 5 8500 fdc123
Lancia|Delta Integrale|R 334 1100 220 AWD 4 7800 f7f3ee
BMW|M3 Competition|D 510 1730 290 RWD 6 7200 247a46
Audi|RS 6 Avant|D 630 2090 305 AWD 8 6800 424a53
Cadillac|CT5-V Blackwing|D 668 1880 322 RWD 8 6600 145bbd
Xiaomi|SU7 Ultra|E 1548 2360 350 AWD 0 27200 f0da19
Porsche|Taycan Turbo GT|E 1034 2290 305 AWD 0 16000 7d669b
Tesla|Model S Plaid|E 1020 2162 322 AWD 0 20000 cb2334
NIO|EP9|H 1360 1735 313 AWD 0 16000 1e66cf
Hyundai|IONIQ 5 N|E 650 2235 260 AWD 0 21000 88c4e5
Lamborghini|Urus|U 650 2200 305 AWD 8 6800 ffc51f
Porsche|Cayenne Turbo GT|U 659 2245 305 AWD 8 6800 728595
Range Rover|Sport SV|U 635 2560 290 AWD 8 7200 525856
Honda|Civic Type R|B 330 1430 275 FWD 4 7000 ebedeb
Volkswagen|Golf GTI|B 245 1440 250 FWD 4 6700 ce2025
MINI|Cooper S|B 204 1335 242 FWD 4 6500 12624b
Honda|Fit|B 130 1080 190 FWD 4 6800 f7aa31
Toyota|Corolla|D 141 1350 185 FWD 4 6200 e4e8ec
Porsche|911 GT3 Touring|S 510 1435 318 RWD 6 9000 476a80
Porsche|911 GT3 PDK|S 510 1435 318 RWD 6 9000 168acf`;
var cars = data.split("\n").map((row, id) => {
  const [brand, name, params] = row.split("|");
  const [type, hp, mass, limit, drive, cyl, rpm, color] = params.split(" ");
  const [category, grip, drag, down, base, length, width, height] = specs[type];
  const classic = id === 3 || id === 5;
  const profile2 = { id, brand, name, type, hp: +hp, mass: +mass, limit: +limit, drive, cyl: +cyl, rpm: +rpm, color: "#" + color, category, grip: classic ? 1.45 : grip, drag, down: classic ? 2 : down, base, length, width, height };
  if (id === 33) Object.assign(profile2, { base: 2.457, length: 4.572, width: 1.9, height: 1.322, grip: 1.38, drag: 0.87, down: 2.12, turnRadius: 5.25, rearSteer: [-0.052, 0.026], color: "#e7eaef", wheels: [[1.58, 0.275, 0.35025], [1.534, 0.335, 0.3672]] });
  if (id === 34) Object.assign(profile2, { base: 2.65, length: 4.527, width: 1.937, height: 1.213, down: 140 * 9.81 / (0.612 * (200 / 3.6) ** 2), aeroFront: 0.41, wheels: [[1.672, 0.235, 0.336], [1.606, 0.295, 0.357]] });
  dimensions(profile2);
  if (id === 4) profile2.wheelRadius = 0.335;
  if (id === 23) profile2.wheels = [[1.656, 0.265, 0.34675], [1.582, 0.325, 0.3642]];
  if (id === 24) Object.assign(profile2, { drag: 0.965, wheels: [[1.675, 0.285, 0.34105], [1.625, 0.335, 0.3545]] });
  if (id === 25) Object.assign(profile2, { down: 800 * 9.81 / (0.612 * (250 / 3.6) ** 2), aeroFront: 0.415, drag: 1.025, wheels: [[1.663, 0.245, 0.33975], [1.593, 0.315, 0.3485]] });
  if (id === 26) Object.assign(profile2, { turnRadius: (11 - 0.265) / 2, drag: 0.278 * 1.88, down: 40 * 9.81 / (0.612 * (250 / 3.6) ** 2), wheels: [[1.721, 0.265, 0.34675], [1.666, 0.325, 0.3642]] });
  if (id === 27) profile2.wheels = [[1.749, 0.285, 0.3395], [1.661, 0.355, 0.35545]];
  if (id === 28) Object.assign(profile2, { drag: 0.8, wheels: [[1.677, 0.265, 0.3208], [1.597, 0.345, 0.3575]] });
  if (id === 29) Object.assign(profile2, { drag: 0.82, turnRadius: (41.7 * 0.3048 - 0.265) / 2, rearSteer: [1 - 2.73 / 2.48, 1 - 2.73 / 3.23], rearLock: Math.PI / 60, wheels: [[1.664, 0.265, 0.34675], [1.612, 0.325, 0.3642]] });
  if (id === 30) profile2.wheels = [[1.731, 0.255, 0.3305], [1.631, 0.355, 0.35545]];
  if (id === 31) profile2.wheels = [[1.535, 0.235, 0.32165], [1.455, 0.315, 0.35765]];
  if (id === 32) profile2.wheels = [[1.661, 0.275, 0.35025], [1.621, 0.315, 0.36425]];
  if (id === 35) Object.assign(profile2, { drag: 0.875, wheels: [[1.72, 0.265, 0.34675], [1.701, 0.345, 0.3702]] });
  if (id === 36) Object.assign(profile2, { turnRadius: 5.7, wheels: [[1.6, 0.255, 0.356], [1.6, 0.285, 0.354]] });
  if (id === 37) Object.assign(profile2, { turnRadius: (34.1 * 0.3048 - 0.255) / 2, wheels: [[1.594, 0.255, 0.331], [1.589, 0.275, 0.337]] });
  if (id === 38) {
    const dragArea = 0.547, frontalArea = dragArea / 0.32;
    Object.assign(profile2, { drag: dragArea, down: frontalArea * 0.1, aeroFront: 0.04 / 0.1, turnRadius: 5.8, wheels: [[1.51, 0.215, 0.299], [1.54, 0.255, 0.318]] });
  }
  if (id === 39) Object.assign(profile2, { turnRadius: 15.4 * 0.3048 - 0.205 / 2, wheels: [[1.496, 0.205, 0.308], [1.503, 0.205, 0.308]] });
  if (id === 44) Object.assign(profile2, { turnRadius: (40 * 0.3048 - 0.275) / 2, wheels: [[1.578, 0.275, 0.33755], [1.568, 0.285, 0.3395]] });
  if (id === 45) Object.assign(profile2, { turnRadius: (40 * 0.3048 - 0.285) / 2, rearSteer: [-0.125718, 0.051891], wheels: [[1.616, 0.285, 0.3649], [1.616, 0.285, 0.3649]] });
  if (id === 46) Object.assign(profile2, { turnRadius: (42.6 * 0.3048 - 0.275) / 2, wheels: [[1.60782, 0.275, 0.33755], [1.58242, 0.305, 0.3328]] });
  if (id === 47) profile2.wheels = [[1.689, 0.265, 0.359], [1.682, 0.305, 0.359]];
  if (id === 48) profile2.wheels = [[1.683, 0.265, 0.35945], [1.643, 0.305, 0.3582]];
  if (id === 49) profile2.wheels = [[1.672, 0.265, 0.35945], [1.642, 0.295, 0.3552]];
  if (id === 50) Object.assign(profile2, { drag: 1.22, down: 24019 / (0.612 * (313 / 3.6) ** 2), finalDrive: 4.283, wheelTorque: 6334, wheels: [[1.86, 0.32, 0.3525], [1.825, 0.32, 0.3525]] });
  if (id === 51) Object.assign(profile2, { turnRadius: (40.7 * 0.3048 - 0.275) / 2, wheels: [[1.66624, 0.275, 0.36295], [1.67132, 0.275, 0.36295]] });
  if (id === 52) Object.assign(profile2, { turnRadius: (38.7 * 0.3048 - 0.285) / 2, rearSteer: [-0.1, 0.046], rearLock: Math.PI / 60 });
  if (id === 55) profile2.wheels = [[1.625, 0.265, 0.3208], [1.615, 0.265, 0.3208]];
  if (id === 56) profile2.wheels = [[1.504, 0.235, 0.32355], [1.504, 0.235, 0.32355]];
  if (id === 57) profile2.wheels = [[1.479, 0.215, 0.3146], [1.479, 0.215, 0.3146]];
  if (id === 58) profile2.turnRadius = (35.1 * 0.3048 - 0.185) / 2;
  if (id === 59) profile2.turnRadius = (35.6 * 0.3048 - 0.225) / 2;
  if (id === 60 || id === 61) Object.assign(profile2, { base: 2.457, length: 4.573, width: 1.852, height: 1.279, grip: 1.29, drag: id === 61 ? 0.715 : 0.71, down: id === 61 ? 0.708 : 0.48, wheels: [[1.601, 0.255, 0.34325], [1.553, 0.315, 0.3612]] });
  fitWheels(profile2);
  return profile2;
});
var clamp2 = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
var wrap = (index, count) => (index % count + count) % count;
function segmentDistance(firstStart, firstEnd, secondStart, secondEnd) {
  const firstEast = firstEnd.x - firstStart.x, firstSouth = firstEnd.z - firstStart.z;
  const secondEast = secondEnd.x - secondStart.x, secondSouth = secondEnd.z - secondStart.z;
  const offsetEast = firstStart.x - secondStart.x, offsetSouth = firstStart.z - secondStart.z;
  const firstLength = firstEast * firstEast + firstSouth * firstSouth;
  const secondLength = secondEast * secondEast + secondSouth * secondSouth;
  const mixed = firstEast * secondEast + firstSouth * secondSouth;
  const firstOffset = firstEast * offsetEast + firstSouth * offsetSouth;
  const secondOffset = secondEast * offsetEast + secondSouth * offsetSouth;
  if (firstLength < 1e-12 || secondLength < 1e-12) return null;
  const denominator = firstLength * secondLength - mixed * mixed;
  let alongFirst = denominator > 1e-12 ? clamp2((mixed * secondOffset - firstOffset * secondLength) / denominator) : clamp2(-firstOffset / firstLength);
  let alongSecond = (mixed * alongFirst + secondOffset) / secondLength;
  if (alongSecond < 0) {
    alongSecond = 0;
    alongFirst = clamp2(-firstOffset / firstLength);
  } else if (alongSecond > 1) {
    alongSecond = 1;
    alongFirst = clamp2((mixed - firstOffset) / firstLength);
  }
  const east = offsetEast + alongFirst * firstEast - alongSecond * secondEast;
  const south = offsetSouth + alongFirst * firstSouth - alongSecond * secondSouth;
  return { distance: Math.hypot(east, south), alongFirst, alongSecond };
}
function separateCrossings(points, get) {
  const count = points.length, span = 32, blocks = [];
  for (let start = 0; start < count; start += span) {
    const end = Math.min(start + span, count);
    let left = Infinity, right = -Infinity, near = Infinity, far = -Infinity;
    for (let index = start; index <= end; index++) {
      const { x, z } = get(index);
      left = Math.min(left, x);
      right = Math.max(right, x);
      near = Math.min(near, z);
      far = Math.max(far, z);
    }
    blocks.push({ start, end, left, right, near, far });
  }
  const candidates = [];
  for (let first = 0; first < count - 35; first++) {
    if (first % span === 0) {
      const block = first / span, here = blocks[block];
      candidates.length = 0;
      for (let next = block + 1; next < blocks.length; next++) {
        const other = blocks[next];
        if (other.left <= here.right + 2 && other.right + 2 >= here.left && other.near <= here.far + 2 && other.far + 2 >= here.near) candidates.push(other);
      }
    }
    if (!candidates.length) continue;
    const one = points[first], nextOne = points[first + 1];
    const left = Math.min(one.x, nextOne.x), right = Math.max(one.x, nextOne.x) + 2;
    const near = Math.min(one.z, nextOne.z), far = Math.max(one.z, nextOne.z) + 2;
    const limit = Math.min(count, count + first - 35);
    for (const bounds of candidates) {
      if (bounds.left > right || bounds.right + 2 < left || bounds.near > far || bounds.far + 2 < near) continue;
      const end = Math.min(bounds.end, limit);
      for (let second = Math.max(first + 35, bounds.start); second < end; second++) {
        const two = points[second], nextTwo = get(second + 1);
        if (Math.min(two.x, nextTwo.x) > right || Math.max(two.x, nextTwo.x) + 2 < left || Math.min(two.z, nextTwo.z) > far || Math.max(two.z, nextTwo.z) + 2 < near) continue;
        const closest = segmentDistance(one, nextOne, two, nextTwo);
        if (!closest || closest.distance > 2) continue;
        const firstHeight = one.y + (nextOne.y - one.y) * closest.alongFirst;
        const secondHeight = two.y + (nextTwo.y - two.y) * closest.alongSecond;
        if (Math.abs(firstHeight - secondHeight) > 8) continue;
        const offset = 8.5 - Math.abs(firstHeight - secondHeight);
        const higher = Math.round(firstHeight > secondHeight ? first + closest.alongFirst : second + closest.alongSecond);
        for (let shift = -48; shift <= 48; shift++) get(higher + shift).y += offset * (1 + Math.cos(Math.PI * shift / 48)) / 2;
      }
    }
  }
}
function closedSpline(nodes) {
  const count = nodes.length, knots = new Float64Array(count), coefficients = new Float64Array(count * 12);
  for (let i = 0; i < count; i++) knots[i] = Math.pow(nodes[i].distanceToSquared(nodes[(i + 1) % count]), 0.25);
  function axis(offset, a, b, c, d, left, span, right) {
    const slope = (c - b) / span;
    const start = ((b - a) / left - (c - a) / (left + span) + slope) * span;
    const end = (slope - (d - b) / (span + right) + (d - c) / right) * span;
    coefficients[offset] = b;
    coefficients[offset + 1] = start;
    coefficients[offset + 2] = -3 * b + 3 * c - 2 * start - end;
    coefficients[offset + 3] = 2 * b - 2 * c + start + end;
  }
  for (let i = 0; i < count; i++) {
    const previous = i === 0 ? count - 1 : i - 1, next = (i + 1) % count;
    const a = nodes[previous], b = nodes[i], c = nodes[next], d = nodes[(i + 2) % count];
    const span = knots[i] < 1e-4 ? 1 : knots[i];
    const left = knots[previous] < 1e-4 ? span : knots[previous], right = knots[next] < 1e-4 ? span : knots[next];
    axis(i * 12, a.x, b.x, c.x, d.x, left, span, right);
    axis(i * 12 + 4, a.y, b.y, c.y, d.y, left, span, right);
    axis(i * 12 + 8, a.z, b.z, c.z, d.z, left, span, right);
  }
  function value(offset, t, square, cube) {
    return coefficients[offset] + coefficients[offset + 1] * t + coefficients[offset + 2] * square + coefficients[offset + 3] * cube;
  }
  return (fraction, point) => {
    const station = count * fraction, index = Math.floor(station), offset = index === count ? 0 : index * 12;
    const t = station - index, square = t * t, cube = square * t;
    return point.set(value(offset, t, square, cube), value(offset + 4, t, square, cube), value(offset + 8, t, square, cube));
  };
}
function sampleRoute(nodes, count, length) {
  const sample = closedSpline(nodes), divisions = count * 6;
  const lengths = new Float64Array(divisions + 1), previous = sample(0, new Vector3()), current = new Vector3();
  for (let i = 1; i <= divisions; i++) {
    sample(i / divisions, current);
    lengths[i] = lengths[i - 1] + current.distanceTo(previous);
    previous.copy(current);
  }
  const total = lengths[divisions], scale = length / total, points = new Array(count);
  let segment = 0;
  for (let i = 0; i < count; i++) {
    const distance = i / count * total;
    while (lengths[segment + 1] <= distance) segment++;
    const fraction = (distance - lengths[segment]) / (lengths[segment + 1] - lengths[segment]);
    points[i] = sample((segment + fraction) / divisions, new Vector3()).multiplyScalar(scale);
  }
  return points;
}
function route(track) {
  const nodes = [];
  for (const point of track.points) if (!nodes.length || point.distanceTo(nodes.at(-1)) > 1.5) nodes.push(point);
  while (nodes.at(-1).distanceTo(nodes[0]) < 2) nodes.pop();
  const dense = [];
  nodes.forEach((point, index) => {
    const next = nodes[(index + 1) % nodes.length], steps = Math.ceil(point.distanceTo(next) / 20);
    for (let step2 = 0; step2 < steps; step2++) dense.push(point.clone().lerp(next, step2 / steps));
  });
  const count = Math.round(track.length / 3), step = track.length / count;
  const points = sampleRoute(dense, count, track.length);
  const get = (index) => points[index >= 0 && index < count ? index : wrap(index, count)];
  const hills = { BE: 28, AT: 22, JP: 16, DE: 14, DE2: 109, US: 14, BR: 13, PT: 16, IT: 1.5, A02: 37 }[track.id] ?? (track.city ? 1.2 : 5);
  points.forEach((point, index) => {
    const phase = 2 * Math.PI * index / count;
    point.y = track.heightAt?.(index / count) ?? hills * (0.72 * Math.sin(phase * 2) + 0.24 * Math.cos(phase * 4) + 0.14 * Math.sin(phase * 7));
    point.width = track.widthAt?.(index / count) ?? track.width;
  });
  separateCrossings(points, get);
  const delta = new Vector3();
  points.forEach((point, index) => {
    delta.subVectors(get(index + 2), get(index - 2)).normalize();
    point.yaw = Math.atan2(delta.x, -delta.z);
    point.rx = Math.cos(point.yaw);
    point.rz = Math.sin(point.yaw);
    point.grade = delta.y;
  });
  points.forEach((point, index) => {
    const turn = get(index + 1).yaw - get(index - 1).yaw;
    point.curve = Math.atan2(Math.sin(turn), Math.cos(turn)) / (2 * step);
    point.bank = track.bankAt?.(index / count, point.curve) ?? clamp2(point.curve * 1.6, -0.095, 0.095);
  });
  function railProfile(side, profile2, distance = 0) {
    for (let key = 1; key < profile2.length; key++) {
      const [begin, startWidth] = profile2[key - 1], [finish, endWidth] = profile2[key];
      for (let index = Math.ceil((distance + begin) / step); index * step < distance + finish; index++) {
        const point = get(index), phase = (index * step - distance - begin) / (finish - begin);
        const inset = 5.52 - startWidth - (endWidth - startWidth) * phase * phase * (3 - 2 * phase);
        if (side < 0) point.wallInsetLeft = point.railInsetLeft = inset;
        else point.wallInsetRight = point.railInsetRight = inset;
      }
    }
  }
  function markSections(field, mask, sections) {
    for (const [begin, end] of sections) {
      for (let index = Math.round(begin / step); index < Math.round(end / step); index++) get(index)[field] |= mask;
    }
  }
  if (track.id === "JP") {
    for (let index = 0; index < count; index++) {
      const point = get(index), station = index * step;
      point.gravelSide = station >= 2474 && station < 2580 ? -1 : Math.abs(point.curve) > 4e-3 ? -Math.sign(point.curve) : 0;
    }
  }
  if (track.id === "NL") {
    const [tarzan, , hugenholtz, , slotemaker, , , masters, ninth, , hans, , , arie] = track.landmarks;
    markSections("apronMask", 1, [[tarzan.entry - 58, tarzan.exit + 20], [masters.exit - 28, ninth.entry + 12], [hans.entry - 18, hans.distance + 12], [arie.entry, arie.exit]]);
    markSections("apronMask", 2, [[hugenholtz.entry - 22, hugenholtz.exit + 18], [slotemaker.distance + 12, slotemaker.distance + 60]]);
  }
  if (track.id === "US5" || track.id === "US9") {
    for (const point of points) {
      point.kerbMask = 0;
      point.wallInsetLeft = point.railInsetLeft = 0;
      point.wallInsetRight = point.railInsetRight = 0;
    }
  }
  if (track.id === "US5") {
    markSections("kerbMask", 1, [[387, 610], [883, 1064], [1932, 1967], [2019, 2038], [2465, 2514], [2692, 2899], [4256, 4391], [4677, 4776], [5095, 5154]]);
    markSections("kerbMask", 2, [[321, 377], [639, 841], [1108, 1310], [1952, 2111], [2159, 2531], [2902, 2965], [3196, 3417], [3948, 4069], [4377, 4452], [4752, 4871], [4979, 5100]]);
    markSections("kerbMask", 8, [[1873, 1911]]);
    markSections("kerbMask", 4, [[4024, 4135]]);
    for (let index = Math.round(321 / step); index < Math.round(377 / step); index++) get(index).lowKerb = true;
    for (const [begin, end, side] of [
      [306, 525, -1],
      [552, 807, -1],
      [810, 1065, -1],
      [1116, 1365, 1],
      [1932, 2055, 1],
      [2202, 2352, -1],
      [2652, 2910, 1],
      [3198, 3351, -1],
      [3948, 4158, -1],
      [4275, 4386, 1],
      [4692, 4920, 1],
      [4992, 5088, -1]
    ]) {
      for (let index = Math.round(begin / step); index < Math.round(end / step); index++) get(index).projectWall = side;
    }
    markSections("apronMask", 1, [[312, 612], [1886, 1934], [2038, 2481], [3931, 4135], [4981, 5154]]);
    markSections("apronMask", 2, [[1873, 1911], [1936, 2055], [2478, 2545], [4284, 4412], [4673, 4902]]);
    railProfile(-1, [
      [312, 5.52],
      [318, 6],
      [324, 9.2],
      [330, 9.9],
      [336, 12],
      [342, 16.2],
      [348, 22.5],
      [354, 31.8],
      [357, 37.8],
      [360, 44.2],
      [363, 47.1],
      [366, 46.2],
      [372, 41.4],
      [378, 37.6],
      [384, 35],
      [390, 33.2],
      [396, 31.6],
      [402, 29.8],
      [408, 28.3],
      [414, 27],
      [420, 25.1],
      [426, 23],
      [432, 21],
      [438, 18.9],
      [444, 17.2],
      [450, 16.2],
      [456, 15.2],
      [462, 14.2],
      [468, 13.1],
      [474, 12.1],
      [480, 11.1],
      [486, 10.1],
      [492, 9.1],
      [498, 8.2],
      [525, 5.52]
    ]);
    railProfile(-1, [
      [525, 5.52],
      [552, 7.3],
      [564, 5.5],
      [576, 5.5],
      [588, 7.1],
      [600, 5.5],
      [612, 4],
      [624, 2.8],
      [636, 2.1],
      [684, 2.1],
      [720, 2.2],
      [744, 2.5],
      [768, 2.5],
      [780, 3.2],
      [804, 2.9],
      [828, 3.5],
      [840, 4.9],
      [852, 6.6],
      [864, 8.3],
      [876, 9.8],
      [888, 11.1],
      [900, 12],
      [912, 13],
      [924, 13.9],
      [936, 14.1],
      [948, 14.5],
      [960, 14.5],
      [972, 14.2],
      [984, 14.3],
      [996, 13.8],
      [1008, 12.8],
      [1020, 11.3],
      [1032, 9.1],
      [1044, 6.7],
      [1056, 3.4],
      [1068, 2.3],
      [1140, 2.2],
      [1176, 2.4],
      [1212, 2.2],
      [1296, 2.1],
      [1368, 2.6],
      [1452, 5.52]
    ]);
    railProfile(1, [
      [525, 5.52],
      [552, 2.8],
      [576, 3],
      [582, 5.6],
      [588, 7.8],
      [600, 8.5],
      [612, 6.4],
      [624, 4.8],
      [636, 3.6],
      [648, 2.2],
      [672, 1.9],
      [768, 1.9],
      [792, 2.1],
      [804, 2.7],
      [816, 3.5],
      [828, 2.6],
      [840, 2.3],
      [846, 4.4],
      [852, 7.2],
      [864, 8.4],
      [876, 7.2],
      [888, 5.4],
      [900, 3.4],
      [912, 2],
      [924, 1.9],
      [1092, 1.9],
      [1116, 2.4],
      [1128, 3.2],
      [1140, 3.4],
      [1152, 3.8],
      [1176, 4.1],
      [1188, 4.5],
      [1212, 4.8],
      [1224, 4.6],
      [1236, 4.1],
      [1248, 4.4],
      [1260, 4.2],
      [1272, 3.8],
      [1284, 3.3],
      [1296, 3],
      [1308, 2.8],
      [1332, 2.5],
      [1344, 5.8],
      [1356, 4.7],
      [1368, 3.9],
      [1452, 5.52]
    ]);
    railProfile(-1, [
      [1790, 5.52],
      [1827, 2.5],
      [1886, 3],
      [1943, 13.5],
      [2044, 13.5],
      [2089, 11],
      [2143, 6.3],
      [2166, 5.7],
      [2202, 7],
      [2220, 8],
      [2226, 11.4],
      [2232, 15.4],
      [2238, 20],
      [2244, 25.2],
      [2250, 31],
      [2256, 37.3],
      [2262, 42.1],
      [2268, 45.6],
      [2274, 40.8],
      [2280, 36.5],
      [2286, 32.6],
      [2292, 29.3],
      [2298, 26.5],
      [2304, 23.5],
      [2310, 20.1],
      [2316, 17.6],
      [2322, 15.6],
      [2328, 14],
      [2334, 12.8],
      [2340, 11.7],
      [2346, 10.4],
      [2352, 9.4],
      [2358, 8.3],
      [2364, 7.3],
      [2376, 6.6],
      [2382, 6],
      [2404, 5.2],
      [2434, 6.4],
      [2465, 4.6],
      [2486, 4.2],
      [2515, 1.9],
      [2607, 1.9],
      [2654, 2.8],
      [2700, 4.2],
      [2736, 2.2],
      [2780, 2.6],
      [2815, 5.2],
      [2841, 4.7],
      [2879, 2.3],
      [2929, 4.1],
      [2973, 3.4],
      [3006, 3.7],
      [3102, 2.4],
      [3160, 5.52]
    ]);
    railProfile(1, [
      [1880, 5.52],
      [1904, 3.8],
      [1923, 4.1],
      [1938, 3.5],
      [1941, 4.5],
      [1944, 9.3],
      [1947, 16.7],
      [1950, 28.8],
      [1953, 39.2],
      [1956, 37.3],
      [1959, 36.3],
      [1962, 35.8],
      [1968, 35.2],
      [1974, 34.8],
      [1980, 34.6],
      [1989, 34.4],
      [1998, 34.2],
      [2004, 34.1],
      [2010, 34.2],
      [2016, 34.5],
      [2019, 34.9],
      [2022, 35.2],
      [2025, 34.9],
      [2028, 33.7],
      [2031, 32],
      [2034, 30.7],
      [2037, 29.8],
      [2040, 29.4],
      [2046, 28.8],
      [2052, 28.1],
      [2058, 27.6],
      [2064, 27.2],
      [2070, 26.7],
      [2076, 25.7],
      [2082, 24],
      [2088, 21.4],
      [2094, 18.6],
      [2100, 16.2],
      [2106, 14],
      [2112, 11.7],
      [2124, 7.8],
      [2146, 3.6],
      [2163, 3.1],
      [2184, 2.6],
      [2218, 4.7],
      [2250, 4],
      [2270, 4.4],
      [2305, 5.52]
    ]);
    railProfile(-1, [
      [3204, 5.52],
      [3225, 7.1],
      [3237, 9.2],
      [3246, 12.2],
      [3252, 15.8],
      [3255, 18.4],
      [3258, 21],
      [3261, 23.7],
      [3264, 27],
      [3267, 30.1],
      [3270, 33],
      [3273, 35.5],
      [3276, 37.6],
      [3279, 39],
      [3282, 39.3],
      [3285, 38.2],
      [3288, 35.9],
      [3291, 32.8],
      [3294, 29.2],
      [3297, 25],
      [3300, 20.5],
      [3303, 16],
      [3306, 11.7],
      [3309, 9.1],
      [3315, 7.1],
      [3333, 5.9],
      [3350, 5.52]
    ]);
    railProfile(1, [
      [2622, 5.52],
      [2652, 4.4],
      [2658, 4],
      [2670, 4.5],
      [2682, 5],
      [2694, 5],
      [2706, 5.6],
      [2712, 5.5],
      [2724, 4.7],
      [2736, 6.1],
      [2748, 5.1],
      [2760, 5.7],
      [2772, 6.4],
      [2778, 7],
      [2790, 7.1],
      [2802, 6.8],
      [2808, 5.1],
      [2814, 4],
      [2820, 3.1],
      [2835, 2.9],
      [2844, 3],
      [2850, 3.5],
      [2856, 3.8],
      [2862, 4.5],
      [2868, 4.6],
      [2874, 3.9],
      [2880, 4.5],
      [2886, 3.2],
      [2892, 2.9],
      [2910, 2.9],
      [3e3, 4.1],
      [3102, 5.52],
      [3150, 4],
      [3180, 4],
      [3204, 3.6],
      [3228, 2.9],
      [3252, 3.2],
      [3276, 3.3],
      [3300, 2.9],
      [3324, 2.8],
      [3348, 3.2],
      [3372, 3.2],
      [3396, 3],
      [3420, 3.1],
      [3444, 3.6],
      [3462, 3.6],
      [3510, 5.52]
    ]);
    railProfile(-1, [
      [3910, 5.52],
      [3948, 4],
      [3960, 4.8],
      [3966, 8],
      [3972, 13.1],
      [3975, 16.6],
      [3978, 21],
      [3981, 26.2],
      [3984, 32.5],
      [3987, 39.8],
      [3990, 48.4],
      [3993, 56.5],
      [3996, 62.3],
      [3999, 61.4],
      [4002, 59.1],
      [4005, 56.7],
      [4008, 54.7],
      [4011, 52.4],
      [4014, 50.3],
      [4017, 48.5],
      [4020, 45.6],
      [4023, 42.8],
      [4026, 38.8],
      [4029, 35.5],
      [4032, 32.6],
      [4035, 30.1],
      [4038, 28],
      [4041, 25.9],
      [4044, 24],
      [4047, 22.3],
      [4050, 20.7],
      [4053, 19.4],
      [4059, 17.5],
      [4068, 15.8],
      [4080, 14.3],
      [4095, 12.5],
      [4116, 9.7],
      [4131, 8],
      [4161, 5.52]
    ]);
    railProfile(1, [
      [4260, 5.52],
      [4278, 3.2],
      [4284, 3.8],
      [4287, 4.5],
      [4290, 5.8],
      [4293, 7.1],
      [4296, 8.8],
      [4299, 10.7],
      [4302, 13],
      [4305, 15.5],
      [4308, 18.6],
      [4311, 22.1],
      [4314, 25.9],
      [4317, 29.1],
      [4320, 32.8],
      [4323, 36.9],
      [4326, 41.7],
      [4329, 46.4],
      [4332, 46.8],
      [4335, 45.9],
      [4338, 44.6],
      [4341, 41.5],
      [4344, 36.2],
      [4347, 30.9],
      [4350, 26.1],
      [4353, 21.9],
      [4356, 18.3],
      [4359, 15.1],
      [4362, 12.3],
      [4365, 9.9],
      [4368, 7.7],
      [4371, 5.8],
      [4374, 4.2],
      [4377, 3.1],
      [4383, 2.5],
      [4392, 2.4],
      [4449, 2.7],
      [4485, 5.52]
    ]);
    railProfile(1, [
      [4645, 5.52],
      [4680, 3.2],
      [4692, 3.2],
      [4698, 3.9],
      [4704, 5.8],
      [4710, 8.4],
      [4716, 11.7],
      [4722, 15.6],
      [4728, 20.4],
      [4734, 25.8],
      [4740, 32.2],
      [4746, 38],
      [4752, 42.8],
      [4758, 47.3],
      [4764, 52.1],
      [4770, 52.9],
      [4776, 52.2],
      [4782, 51.8],
      [4794, 51.6],
      [4830, 52.4],
      [4836, 52.5],
      [4842, 49.9],
      [4848, 46.2],
      [4854, 42.6],
      [4860, 38.9],
      [4866, 35.2],
      [4872, 31.5],
      [4878, 27.8],
      [4884, 24.1],
      [4890, 20.4],
      [4896, 16.7],
      [4902, 13],
      [4908, 9.5],
      [4917, 6.2],
      [4923, 5.3]
    ]);
    railProfile(-1, [
      [4530, 5.52],
      [4581, 1.9],
      [4664, 1.9],
      [4718, 2.5],
      [4779, 2.9],
      [4824, 3.2],
      [4847, 2.7],
      [4924, 2.7],
      [4956, 1.9],
      [4995, 1.9],
      [4998, 2.7],
      [5001, 3.8],
      [5004, 5.4],
      [5007, 10],
      [5010, 14.4],
      [5013, 14.8],
      [5019, 14.7],
      [5025, 14.8],
      [5034, 14.7],
      [5040, 13.9],
      [5046, 13],
      [5052, 11.8],
      [5058, 10.1],
      [5064, 7.9],
      [5070, 5.8],
      [5076, 4.1],
      [5082, 2.9],
      [5088, 2.6],
      [5106, 2.6],
      [5130, 3.8],
      [5154, 5.52]
    ]);
    railProfile(1, [[4923, 5.3], [4956, 2.8], [4977, 2.9], [4994, 3.7], [5031, 3.5], [5075, 4.5], [5098, 3.7], [5144, 5.52]]);
    const loopVerge = [
      [2220, 8],
      [2226, 5],
      [2232, 4.2],
      [2238, 4.9],
      [2244, 6],
      [2250, 7.4],
      [2256, 9.1],
      [2262, 9.6],
      [2268, 10],
      [2274, 10.7],
      [2280, 11.6],
      [2286, 12.7],
      [2292, 12.2],
      [2298, 12],
      [2304, 12.1],
      [2310, 11.7],
      [2316, 10.5],
      [2322, 9.8],
      [2328, 9.4],
      [2334, 8.5],
      [2340, 7.9],
      [2346, 7.6],
      [2352, 7.3],
      [2358, 7.2],
      [2364, 7.3]
    ];
    for (let index = 1; index < loopVerge.length; index++) {
      const [start, near] = loopVerge[index - 1], [end, far] = loopVerge[index];
      for (let station = start; station <= end; station += step) get(station / step).grassEdge = near + (far - near) * (station - start) / (end - start);
    }
    const loopAccess = [
      [2262, 42.1, 42.1],
      [2265, 41.6, 43.85],
      [2268, 38.9, 42.9],
      [2274, 34, 37.8],
      [2280, 29.5, 33.2],
      [2286, 25.6, 29.2],
      [2292, 22.1, 25.7],
      [2298, 19.2, 22.7],
      [2304, 16.8, 20.2],
      [2310, 14.8, 18.2],
      [2316, 13.5, 16.8],
      [2322, 12.6, 15.6],
      [2328, 12.1, 14],
      [2334, 12.8, 12.8]
    ];
    for (let index = 1; index < loopAccess.length; index++) {
      const [start, inner, outer] = loopAccess[index - 1], [end, nextInner, nextOuter] = loopAccess[index];
      for (let station = start; station <= end; station += step) {
        const row = get(station / step), ratio = (station - start) / (end - start);
        row.accessEdge = inner + (nextInner - inner) * ratio;
        row.accessOuter = Math.min(5.52 - row.railInsetLeft, outer + (nextOuter - outer) * ratio);
      }
    }
    const gravelProfiles = [
      [-1, [
        [3984, 0],
        [3987, 0.29],
        [3990, 0.4],
        [3993, 0.53],
        [3996, 0.61],
        [4008, 0.64],
        [4014, 0.65],
        [4023, 0.63],
        [4032, 0.57],
        [4044, 0.56],
        [4053, 0.53],
        [4062, 0.44],
        [4068, 0.28],
        [4080, 0.11],
        [4089, 0]
      ]],
      [1, [
        [4716, 11.7, 11.7],
        [4722, 10.8, 10.8],
        [4728, 12.1, 14.3],
        [4734, 16.1, 20],
        [4740, 20, 26.5],
        [4746, 22.5, 31.6],
        [4752, 23.2, 37.1],
        [4758, 23.4, 41.6],
        [4764, 22.7, 45.5],
        [4770, 21.5, 45.8],
        [4776, 20.8, 46],
        [4782, 20.3, 46],
        [4794, 20, 45.8],
        [4812, 19.9, 46],
        [4836, 19.9, 46.3],
        [4842, 19.7, 43.5],
        [4860, 18.7, 32.8],
        [4872, 18, 25.6],
        [4878, 16.6, 22.1],
        [4884, 12.9, 18.5],
        [4890, 9.5, 14.7],
        [4896, 7.1, 10.9],
        [4899, 6.5, 6.5],
        [4902, 13, 13]
      ]]
    ];
    for (const [side, profile2] of gravelProfiles) {
      const start = Math.round(profile2[0][0] / step), stop = Math.round(profile2.at(-1)[0] / step);
      let segment = 1;
      for (let index = start; index <= stop; index++) {
        const point = get(index), rail = 5.52 - (side < 0 ? point.railInsetLeft : point.railInsetRight);
        const station = index * step;
        while (segment < profile2.length - 1 && station > profile2[segment][0]) segment++;
        const [from, near, firstOuter] = profile2[segment - 1], [to, far, lastOuter] = profile2[segment];
        const fraction = clamp2((station - from) / (to - from));
        point.gravelSide = side;
        const boundary = near + (far - near) * fraction;
        point.gravelEdge = firstOuter === void 0 ? rail - (rail - 1.56) * boundary : boundary;
        point.gravelOuter = firstOuter === void 0 ? rail : firstOuter + (lastOuter - firstOuter) * fraction;
        point.gravelHeight = 6e-3 - 2e-3 * clamp2(point.gravelOuter - point.gravelEdge);
      }
    }
  }
  if (track.id === "US9") {
    markLagunaLips(get, step);
    for (const apron of lagunaAprons) for (let key = 1; key < apron.length; key++) {
      const [start, near] = apron[key - 1], [end, far] = apron[key];
      const first = Math.round(start / step), last = Math.round(end / step);
      for (let index = first; index <= last; index++) {
        get(index).apronEdge = near + (far - near) * (index - first) / (last - first);
        if (apron === corkscrewPaint) get(index).greenApron = true;
      }
    }
    railProfile(1, [
      [204, 5.52],
      [240, 11.5],
      [288, 22.1],
      [318, 25.3],
      [339, 31.4],
      [363, 37.9],
      [381, 39.5],
      [408, 36.7],
      [426, 30.4],
      [444, 25.2],
      [453, 26.8],
      [462, 33.3],
      [471, 41.5],
      [480, 49.4],
      [486, 58.4],
      [492, 62.2],
      [498, 57.6],
      [504, 45.3],
      [510, 32.7],
      [516, 23.2],
      [525, 20.2],
      [537, 18.3],
      [555, 20.5],
      [579, 23.7],
      [603, 24.6],
      [624, 23.7],
      [651, 20.3],
      [678, 17.4],
      [711, 11.5],
      [747, 5.52]
    ]);
    railProfile(-1, [
      [564, 5.52],
      [606, 9.2],
      [624, 10.9],
      [642, 12.3],
      [660, 15],
      [678, 16.5],
      [696, 18.5],
      [714, 20.2],
      [732, 19.5],
      [750, 19.2],
      [759, 19.8],
      [768, 21.8],
      [777, 27.1],
      [786, 31.5],
      [795, 35.9],
      [804, 42.7],
      [810, 44.5],
      [816, 42.6],
      [822, 37.2],
      [831, 33.6],
      [840, 31.1],
      [858, 27.5],
      [876, 24.1],
      [894, 18.6],
      [912, 13.3],
      [930, 8.6],
      [939, 10.3],
      [963, 11.8],
      [1002, 12.5],
      [1020, 13.2],
      [1029, 14.5],
      [1038, 17.1],
      [1047, 21.5],
      [1056, 28.8],
      [1065, 40.6],
      [1071, 46.5],
      [1077, 43.2],
      [1083, 38.3],
      [1092, 32.7],
      [1101, 29.2],
      [1110, 26.8],
      [1128, 23],
      [1146, 20.8],
      [1164, 19],
      [1200, 17.7],
      [1218, 17.3],
      [1236, 17.9],
      [1296, 5.52]
    ]);
    railProfile(1, [
      [1419, 5.52],
      [1443, 12.9],
      [1461, 13.1],
      [1488, 12.1],
      [1500, 11.6],
      [1515, 13],
      [1524, 16.1],
      [1533, 20.2],
      [1542, 26.6],
      [1551, 28.6],
      [1560, 27.4],
      [1569, 23.9],
      [1578, 18.9],
      [1587, 15.6],
      [1605, 13],
      [1623, 13.7],
      [1641, 14.4],
      [1659, 15.9],
      [1686, 19],
      [1713, 21.4],
      [1731, 19.2],
      [1785, 5.52]
    ]);
    railProfile(1, [
      [1932, 5.52],
      [1944, 6.1],
      [1950, 8.2],
      [1956, 15],
      [1962, 24.1],
      [1968, 31.5],
      [1977, 29.9],
      [1995, 28.1],
      [2013, 26.5],
      [2040, 24.6],
      [2067, 21.4],
      [2085, 17.3],
      [2103, 14.2],
      [2121, 12.3],
      [2139, 10.9],
      [2178, 5.52]
    ]);
    railProfile(1, [
      [2616, 5.52],
      [2625, 11.2],
      [2643, 16],
      [2661, 16.9],
      [2679, 20.1],
      [2688, 23.1],
      [2697, 27.8],
      [2706, 34.5],
      [2715, 43.6],
      [2724, 55.9],
      [2733, 70.1],
      [2742, 75.7],
      [2751, 65.8],
      [2760, 51.7],
      [2769, 42.8],
      [2778, 38.3],
      [2796, 33.1],
      [2814, 28.8],
      [2832, 24.7],
      [2850, 20.8],
      [2877, 21.6],
      [2904, 23.5],
      [2952, 5.52]
    ]);
    railProfile(-1, [
      [2877, 5.52],
      [2910, 14.7],
      [2940, 17.3],
      [2958, 17.7],
      [2967, 21.7],
      [2976, 27],
      [2985, 36.8],
      [2994, 39.1],
      [3003, 37.5],
      [3012, 45],
      [3021, 48.5],
      [3030, 43],
      [3039, 39.9],
      [3057, 36.4],
      [3075, 33.6],
      [3102, 29.1],
      [3129, 24.4],
      [3156, 19.7],
      [3174, 16.5],
      [3210, 5.52]
    ]);
    const turns = new Map(track.landmarks.map((bend) => [bend.turn, bend]));
    const left = [[422, 483], [504, 556], [671, 751], [823, 1004], [1096, 1196], [1498, 1578], [1930, 1976], [2234, 2311], [2440, 2521], [2738, 2780], [2898, 2951], [3260, 3314]];
    const right = [[273, 331], [556, 635], [764, 826], [1030, 1086], [1227, 1487], [1632, 1925], [1968, 2080], [2356, 2444], [2452, 2542], [2619, 2698], [2800, 2846], [2966, 3036], [3163, 3273]];
    for (const [mask, sections] of [[1, left], [2, right], [4, [[47, 239], [2536, 2587], [3028, 3121]]], [8, [[405, 510], [3300, 3387]]]]) {
      markSections("kerbMask", mask, sections);
    }
    for (const [number, side, profile2] of [
      [8, 1, [
        [-139, 5.52],
        [-105, 8.5],
        [-90, 9.2],
        [-71, 7.8],
        [-53, 7.5],
        [-26, 6.4],
        [-17, 6.5],
        [-11, 7.3],
        [-8, 8.3],
        [-5, 10.1],
        [-2, 13],
        [1, 17.8],
        [4, 25.7],
        [7, 34.6],
        [10, 37.1],
        [13, 30.3],
        [16, 24.1],
        [19, 22.8],
        [22, 21.9],
        [25, 20.1],
        [28, 17.4],
        [31, 14.5],
        [34, 11.8],
        [37, 9.4],
        [40, 7.4],
        [43, 6.1],
        [46, 5.52]
      ]],
      ["8A", -1, [
        [-25, 5.52],
        [-8, 5.8],
        [0, 6.3],
        [6, 7.7],
        [9, 10.4],
        [12, 12.8],
        [15, 14.5],
        [27, 14.6],
        [36, 13],
        [45, 11.7],
        [54, 9.2],
        [63, 7],
        [75, 5.52]
      ]],
      [11, 1, [
        [-177, 5.52],
        [-108, 13.7],
        [-78, 15.3],
        [-48, 16.5],
        [-27, 16.5],
        [-15, 17.7],
        [-9, 20.2],
        [-6, 23.6],
        [-3, 30],
        [0, 39.9],
        [3, 40.8],
        [6, 44.5],
        [12, 42.9],
        [18, 41.6],
        [24, 42.7],
        [33, 39.5],
        [42, 36.9],
        [48, 29.7],
        [57, 18.7],
        [66, 14],
        [75, 9],
        [81, 5.52]
      ]]
    ]) {
      railProfile(side, profile2, turns.get(number).distance);
    }
  }
  if (track.id === "AZ") {
    const entry = track.landmarks[7].entry, exit = track.landmarks[11].exit;
    points.forEach((point, index) => {
      const phase = clamp2(1 + Math.min(index * step - entry, exit - index * step) / 60);
      const inset = 5.2 * phase * phase * (3 - 2 * phase);
      point.wallInsetLeft = point.railInsetLeft = inset;
      point.wallInsetRight = point.railInsetRight = inset;
    });
  }
  if (track.id === "CA") {
    const turns = track.landmarks;
    const taper = (value) => clamp2(value) ** 2 * (3 - 2 * clamp2(value));
    const inset = (station, turn, hold = 78, finish = 130) => {
      const { distance, exit } = turns[turn - 1];
      const approach = taper((station - distance + 12) / (exit - distance + 12));
      const departure = taper((exit + finish - station) / (finish - hold));
      return (5.52 + 0.034 - 1.8) * approach * departure;
    };
    const flare = (station, turn, extent, start, finish) => {
      const { distance, exit } = turns[turn - 1];
      return extent * taper((station - distance - start) / 24) * taper((exit + finish - station) / 29);
    };
    points.forEach((point, index) => {
      const station = step * index;
      const left = flare(station, 9, 4.8, -15, 32) + flare(station, 14, 4.8, -15, 69);
      const right = flare(station, 1, 8.4, -22, 52);
      point.wallInsetLeft = point.railInsetLeft = inset(station, 8, 6, turns[8].entry - turns[7].exit) - left;
      point.wallInsetRight = point.railInsetRight = inset(station, 4) + inset(station, 14) - right;
    });
    for (const number of [2, 8, 10, 13]) {
      const apex = Math.round(turns[number - 1].distance / step);
      for (const shift of [-2, 0, 2]) get(apex + shift).rightDrain = 0.072;
    }
  }
  if (track.id === "DE2") {
    for (const point of points) {
      point.gravelSide = 0;
      point.paverSide = 0;
    }
    for (const [name, field, start, end, side] of [
      ["Aremberg", "gravelSide", -48, 69, -1],
      ["Br\xFCnnchen", "paverSide", -48, 97, -1],
      ["Adenauer Forst", "paverSide", -43, 67, 1]
    ]) {
      const center = track.landmarks.find((mark) => mark.name === name)?.distance;
      if (center == null) continue;
      for (let row = Math.round((center + start) / step); row < Math.round((center + end) / step); row++) get(row)[field] = side;
    }
  }
  track.fitMonzaEdges?.(points, step, track);
  return { track, points, step, count, get };
}
function speeds(path, car, wet = false) {
  const { points, count, step } = path, grip = car.grip * (wet ? 0.73 : 1);
  const usable = grip * 8.1 / 9.81, downforce = grip * car.down * 0.5 / car.mass, top = car.limit / 3.6;
  const limits = new Array(count), speeds2 = new Array(count);
  for (let index = 0; index < count; index++) {
    const point = points[index];
    const curve = Math.abs(point.curve);
    const bank = path.track.oval ? point.bank * Math.sign(point.curve) : 0;
    const cosine = 1 / Math.sqrt(1 + bank * bank);
    const support = Math.max(1, 9.81 * cosine * (usable + bank));
    const demand = curve * cosine * (1 - usable * bank) - downforce;
    limits[index] = Math.min(top, Math.sqrt(support / Math.max(2e-4, demand)));
    const grade = ((point.grade ?? 0) + (points[(index + 1) % count].grade ?? 0)) / 2;
    const deceleration = Math.max(1, 6.4 * grip * Math.sqrt(Math.max(0, 1 - grade * grade)) + 9.81 * grade);
    speeds2[index] = 2 * step * deceleration;
  }
  let ahead = limits[0];
  for (let lap = 0; lap < 2; lap++) for (let index = count - 1; index >= 0; index--) {
    ahead = limits[index] = Math.min(limits[index], Math.sqrt(ahead ** 2 + speeds2[index]));
  }
  for (let index = 0; index < count; index++) {
    speeds2[index] = Math.min(limits[index], limits[index >= 2 ? index - 2 : wrap(index - 2, count)], limits[index >= 4 ? index - 4 : wrap(index - 4, count)], limits[(index + 2) % count]);
  }
  return speeds2;
}
// Annotate the CommonJS export names for ESM import in node:
0 && (module.exports = {
  cars,
  clamp,
  route,
  speeds,
  tracks,
  wrap
});
/*! Bundled license information:

three/build/three.module.js:
  (**
   * @license
   * Copyright 2010-2024 Three.js Authors
   * SPDX-License-Identifier: MIT
   *)
*/
