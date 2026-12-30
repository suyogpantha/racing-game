// ===========================================================================
// track.js — circuit definitions + procedural 3D track geometry
// ===========================================================================
import * as THREE from "three";
import { Reflector } from "../vendor/Reflector.js";

const UP = new THREE.Vector3(0, 1, 0);

// --- circuit definitions -----------------------------------------------------
// Each circuit is described as polar control points [angleDeg, radius] which are
// guaranteed to form a closed, non self-intersecting loop.
export const TRACK_DEFS = {
  coast: {
    id: "coast",
    name: "Coastal Sprint",
    theme: "coast",
    laps: 3,
    roadWidth: 20,
    polar: [
      [0, 219], [36, 224], [72, 210], [108, 211], [144, 201], [180, 216],
      [216, 211], [252, 225], [288, 215], [324, 220]
    ],
  },
  city: {
    id: "city",
    name: "Neon City GP",
    theme: "city",
    laps: 3,
    roadWidth: 22,
    // Smooth, wide street circuit: gentle radius changes between control
    // points so every corner is a clear, raceable sweep — no hairpin kinks.
    polar: [
      [0, 217], [30, 232], [60, 241], [90, 228], [120, 209], [150, 214],
      [180, 236], [210, 240], [240, 217], [270, 197], [300, 205], [330, 220]
    ],
  },
  mountain: {
    id: "mountain",
    name: "Alpine Pass",
    theme: "mountain",
    laps: 3,
    roadWidth: 18,
    polar: [
      [0, 231], [33, 212], [66, 192], [99, 212], [132, 227], [165, 216],
      [198, 230], [231, 235], [264, 214], [297, 223], [330, 226]
    ],
  },
  // --- circuits traced from the official circuit maps -----------------------
  // Explicit [x, z] control points instead of a polar ring, so the silhouette
  // matches the map (hairpins, chicanes and the long diagonal).
  marina: {
    id: "marina",
    name: "Marina Grand Prix",
    theme: "coast",
    laps: 3,
    roadWidth: 20,
    points: [
      [28.6, 117.1], [25.1, 117.3], [21.6, 117.5], [18.2, 117.8],
      [14.7, 118.0], [11.2, 118.3], [7.7, 118.5], [4.2, 118.7],
      [0.7, 119.0], [-2.8, 119.2], [-6.3, 119.5], [-9.8, 119.7],
      [-13.3, 120.0], [-16.8, 120.2], [-20.3, 120.4], [-23.8, 120.7],
      [-27.3, 120.9], [-30.8, 121.2], [-34.3, 121.4], [-37.8, 121.6],
      [-41.3, 121.9], [-44.8, 122.1], [-48.3, 122.4], [-51.8, 122.6],
      [-55.3, 122.9], [-58.8, 122.7], [-62.2, 122.1], [-65.7, 121.5],
      [-69.1, 120.9], [-72.6, 120.2], [-76.0, 119.6], [-79.5, 119.0],
      [-82.9, 118.4], [-86.4, 117.7], [-89.8, 117.1], [-93.2, 116.5],
      [-96.7, 115.9], [-100.1, 115.2], [-103.6, 114.6], [-107.0, 114.0],
      [-110.5, 113.4], [-113.9, 112.7], [-117.4, 112.1], [-120.8, 111.5],
      [-124.3, 110.9], [-127.7, 110.2], [-131.2, 109.6], [-134.6, 109.0],
      [-138.1, 108.3], [-141.5, 107.6], [-144.9, 106.7], [-148.3, 105.9],
      [-151.7, 105.0], [-155.1, 104.1], [-158.5, 103.2], [-161.9, 102.3],
      [-165.2, 101.5], [-168.6, 100.6], [-172.0, 99.7], [-175.4, 98.8],
      [-178.8, 98.0], [-182.2, 97.1], [-185.6, 96.2], [-189.0, 95.3],
      [-192.4, 94.4], [-195.8, 93.6], [-199.2, 92.7], [-202.6, 91.8],
      [-206.0, 90.9], [-209.4, 90.0], [-212.7, 89.2], [-216.1, 88.3],
      [-219.5, 87.3], [-222.6, 85.7], [-225.3, 83.5], [-227.4, 80.7],
      [-229.0, 77.6], [-230.6, 74.4], [-232.1, 71.3], [-233.6, 68.1],
      [-235.1, 65.0], [-236.7, 61.8], [-238.2, 58.7], [-239.7, 55.5],
      [-241.2, 52.3], [-242.7, 49.2], [-244.3, 46.0], [-245.8, 42.9],
      [-247.3, 39.7], [-248.8, 36.6], [-250.4, 33.4], [-251.7, 30.2],
      [-252.3, 26.7], [-252.6, 23.2], [-252.9, 19.7], [-253.3, 16.3],
      [-253.6, 12.8], [-253.9, 9.3], [-254.2, 5.8], [-254.6, 2.3],
      [-254.9, -1.2], [-255.2, -4.7], [-255.5, -8.2], [-255.8, -11.7],
      [-256.2, -15.2], [-256.5, -18.6], [-256.8, -22.1], [-257.1, -25.6],
      [-257.5, -29.1], [-257.7, -32.6], [-257.4, -36.1], [-256.4, -39.4],
      [-255.2, -42.7], [-254.0, -46.0], [-252.8, -49.3], [-251.6, -52.6],
      [-250.4, -55.9], [-249.2, -59.2], [-248.0, -62.5], [-246.8, -65.8],
      [-245.6, -69.1], [-244.4, -72.4], [-243.2, -75.6], [-242.0, -78.9],
      [-240.8, -82.2], [-239.6, -85.5], [-238.4, -88.8], [-237.0, -92.0],
      [-235.1, -95.0], [-232.6, -97.4], [-229.6, -99.3], [-226.3, -100.5],
      [-223.0, -101.4], [-219.6, -102.4], [-216.2, -103.3], [-212.9, -104.3],
      [-209.5, -105.2], [-206.1, -106.2], [-202.7, -107.1], [-199.4, -108.1],
      [-196.0, -109.0], [-192.6, -110.0], [-189.3, -111.0], [-185.9, -111.9],
      [-182.5, -112.9], [-179.1, -113.8], [-175.7, -114.4], [-172.2, -114.3],
      [-168.8, -113.6], [-165.4, -112.8], [-161.9, -112.1], [-158.5, -111.3],
      [-155.1, -110.5], [-151.7, -109.7], [-148.3, -109.0], [-144.8, -108.2],
      [-141.4, -107.4], [-138.0, -106.7], [-134.6, -105.9], [-131.2, -105.1],
      [-127.7, -104.4], [-124.3, -103.6], [-120.9, -102.8], [-117.5, -102.0],
      [-114.1, -101.3], [-110.7, -100.5], [-107.2, -99.7], [-104.0, -98.5],
      [-101.0, -96.6], [-98.2, -94.6], [-95.3, -92.5], [-92.5, -90.5],
      [-89.7, -88.4], [-86.8, -86.4], [-84.0, -84.3], [-81.1, -82.2],
      [-78.3, -80.2], [-75.5, -78.1], [-72.6, -76.1], [-69.8, -74.0],
      [-66.9, -72.0], [-64.1, -69.9], [-61.3, -67.9], [-58.4, -65.8],
      [-55.6, -63.7], [-52.8, -61.7], [-49.9, -59.6], [-47.1, -57.6],
      [-44.2, -55.5], [-41.4, -53.5], [-38.5, -51.5], [-35.6, -49.5],
      [-32.7, -47.5], [-29.9, -45.5], [-27.0, -43.5], [-24.1, -41.5],
      [-21.3, -39.5], [-18.4, -37.4], [-15.5, -35.4], [-12.7, -33.4],
      [-9.8, -31.4], [-6.9, -29.4], [-4.0, -27.4], [-1.2, -25.4],
      [1.7, -23.4], [4.6, -21.4], [7.4, -19.3], [10.5, -17.6],
      [13.8, -16.5], [17.3, -16.2], [20.8, -16.6], [24.2, -17.2],
      [27.7, -17.8], [31.1, -18.4], [34.6, -18.9], [38.0, -19.5],
      [41.5, -20.1], [44.9, -20.7], [48.4, -21.3], [51.8, -21.9],
      [55.3, -22.5], [58.8, -23.1], [62.2, -23.7], [65.7, -24.3],
      [69.1, -24.8], [72.6, -24.9], [76.1, -24.7], [79.6, -24.6],
      [83.1, -24.4], [86.6, -24.3], [90.1, -24.1], [93.6, -24.0],
      [97.1, -23.8], [100.6, -23.7], [104.1, -23.5], [107.6, -23.4],
      [111.1, -23.2], [114.6, -23.1], [118.1, -22.9], [121.6, -22.8],
      [125.1, -22.6], [128.6, -22.5], [132.1, -22.3], [135.6, -22.2],
      [139.1, -22.0], [142.6, -21.7], [146.1, -21.2], [149.6, -20.7],
      [153.0, -20.3], [156.5, -19.8], [160.0, -19.3], [163.5, -18.9],
      [166.9, -18.4], [170.4, -17.9], [173.9, -17.5], [177.4, -17.0],
      [180.8, -16.6], [184.3, -16.1], [187.8, -15.6], [191.3, -15.2],
      [194.7, -14.7], [198.2, -14.2], [201.7, -13.8], [205.2, -13.3],
      [208.6, -12.8], [212.1, -12.3], [215.4, -11.0], [218.3, -9.1],
      [221.0, -6.9], [223.6, -4.6], [226.3, -2.3], [228.9, -0.0],
      [231.6, 2.3], [234.2, 4.6], [236.9, 6.8], [239.6, 9.1],
      [242.2, 11.4], [244.9, 13.7], [247.5, 16.0], [250.2, 18.3],
      [252.8, 20.6], [255.0, 23.4], [256.4, 26.5], [257.2, 29.9],
      [257.3, 33.4], [257.0, 36.9], [256.8, 40.4], [256.5, 43.9],
      [256.2, 47.4], [255.9, 50.9], [255.7, 54.4], [255.4, 57.9],
      [255.1, 61.4], [254.8, 64.8], [254.5, 68.3], [254.3, 71.8],
      [253.7, 75.3], [252.6, 78.6], [251.3, 81.8], [250.0, 85.1],
      [248.7, 88.4], [247.4, 91.6], [246.1, 94.9], [244.5, 98.0],
      [242.2, 100.7], [239.4, 102.8], [236.3, 104.3], [232.9, 105.0],
      [229.4, 105.0], [226.0, 104.3], [222.7, 103.1], [219.4, 101.8],
      [216.2, 100.5], [212.9, 99.2], [209.7, 97.9], [206.4, 96.6],
      [203.2, 95.3], [199.9, 94.0], [196.7, 92.7], [193.4, 91.4],
      [190.1, 90.2], [186.6, 89.8], [183.1, 90.2], [179.8, 91.3],
      [176.8, 92.9], [173.7, 94.8], [170.7, 96.6], [167.7, 98.4],
      [164.7, 100.2], [161.7, 102.0], [158.7, 103.8], [155.7, 105.6],
      [152.7, 107.4], [149.7, 109.2], [146.7, 111.0], [143.7, 112.8],
      [140.6, 114.3], [137.2, 115.1], [133.7, 115.4], [130.2, 115.6],
      [126.7, 115.9], [123.2, 116.1], [119.7, 116.3], [116.2, 116.6],
      [112.7, 116.8], [109.2, 117.0], [105.7, 117.3], [102.2, 117.5],
      [98.7, 117.7], [95.2, 117.9], [91.7, 118.2], [88.2, 118.4],
      [84.7, 118.5], [81.2, 118.4], [77.7, 118.3], [74.2, 118.2],
      [70.7, 118.1], [67.2, 118.0], [63.7, 118.0], [60.2, 117.9],
      [56.7, 117.8], [53.2, 117.7], [49.7, 117.6], [46.2, 117.5],
      [42.7, 117.5], [39.2, 117.4], [35.6, 117.3], [32.1, 117.2]
    ],
  },
  vertex: {
    id: "vertex",
    name: "Vertex Raceway",
    theme: "city",
    laps: 3,
    roadWidth: 19,
    points: [
      [-178.2, 83.7], [-178.6, 80.2], [-179.2, 76.7], [-179.7, 73.3],
      [-180.3, 69.8], [-180.9, 66.4], [-181.5, 62.9], [-182.1, 59.4],
      [-182.6, 56.0], [-183.2, 52.5], [-183.8, 49.1], [-184.4, 45.6],
      [-185.0, 42.1], [-185.5, 38.7], [-186.1, 35.2], [-186.7, 31.8],
      [-187.3, 28.3], [-187.9, 24.8], [-188.4, 21.4], [-189.0, 17.9],
      [-189.6, 14.5], [-190.2, 11.0], [-190.8, 7.5], [-191.2, 4.1],
      [-191.1, 0.6], [-190.9, -2.9], [-190.8, -6.5], [-190.7, -10.0],
      [-190.6, -13.5], [-190.5, -17.0], [-190.4, -20.5], [-190.3, -24.0],
      [-190.2, -27.5], [-190.0, -31.0], [-189.9, -34.5], [-189.8, -38.0],
      [-189.7, -41.5], [-189.6, -45.0], [-189.5, -48.5], [-189.4, -52.0],
      [-189.3, -55.5], [-189.2, -59.0], [-189.0, -62.6], [-188.9, -66.1],
      [-188.8, -69.6], [-188.7, -73.1], [-188.6, -76.6], [-188.5, -80.1],
      [-188.4, -83.6], [-188.3, -87.1], [-188.1, -90.6], [-188.0, -94.1],
      [-187.7, -97.6], [-187.2, -101.1], [-186.7, -104.5], [-186.3, -108.0],
      [-185.8, -111.5], [-185.3, -115.0], [-184.9, -118.5], [-184.4, -121.9],
      [-183.9, -125.4], [-183.5, -128.9], [-183.0, -132.4], [-182.6, -135.8],
      [-182.1, -139.3], [-181.6, -142.8], [-181.2, -146.3], [-180.7, -149.7],
      [-179.7, -153.1], [-178.1, -156.2], [-175.8, -158.8], [-173.0, -160.9],
      [-169.8, -162.4], [-166.4, -163.1], [-162.9, -163.0], [-159.5, -162.2],
      [-156.2, -160.9], [-153.0, -159.6], [-149.8, -158.2], [-146.5, -156.9],
      [-143.3, -155.5], [-140.0, -154.2], [-136.8, -152.8], [-133.7, -151.3],
      [-130.9, -149.1], [-128.7, -146.4], [-127.1, -143.3], [-125.7, -140.1],
      [-124.3, -136.9], [-122.9, -133.7], [-121.4, -130.5], [-120.0, -127.2],
      [-118.6, -124.0], [-117.2, -120.8], [-115.8, -117.6], [-114.4, -114.4],
      [-113.0, -111.2], [-111.6, -108.0], [-110.2, -104.7], [-108.8, -101.5],
      [-107.4, -98.3], [-106.0, -95.1], [-104.6, -91.9], [-103.2, -88.7],
      [-101.8, -85.5], [-100.4, -82.2], [-98.9, -79.1], [-97.0, -76.1],
      [-94.6, -73.6], [-91.6, -71.7], [-88.4, -70.5], [-84.9, -70.0],
      [-81.4, -70.0], [-77.9, -70.0], [-74.4, -70.0], [-70.9, -70.0],
      [-67.4, -70.0], [-63.8, -70.0], [-60.3, -70.0], [-56.8, -70.0],
      [-53.3, -70.0], [-49.8, -70.0], [-46.3, -70.0], [-42.8, -70.0],
      [-39.3, -70.4], [-36.0, -71.4], [-32.7, -72.6], [-29.4, -73.8],
      [-26.1, -75.0], [-22.8, -76.2], [-19.5, -77.3], [-16.2, -78.5],
      [-12.9, -79.7], [-9.5, -80.9], [-6.2, -82.1], [-2.9, -83.2],
      [0.4, -84.4], [3.7, -85.6], [7.0, -86.8], [10.3, -88.0],
      [13.6, -89.1], [16.9, -90.3], [20.2, -91.5], [23.5, -92.7],
      [26.8, -93.9], [30.1, -94.9], [33.6, -95.3], [37.1, -95.5],
      [40.6, -95.8], [44.1, -96.0], [47.6, -96.3], [51.1, -96.5],
      [54.6, -96.8], [58.1, -97.0], [61.6, -97.3], [65.1, -97.6],
      [68.6, -97.8], [72.1, -98.1], [75.6, -98.3], [79.1, -98.6],
      [82.6, -98.8], [86.1, -99.1], [89.6, -99.3], [93.1, -99.6],
      [96.6, -99.8], [100.1, -100.1], [103.6, -100.4], [107.1, -100.6],
      [110.6, -100.9], [114.1, -101.1], [117.6, -101.4], [121.0, -102.1],
      [124.2, -103.6], [127.0, -105.7], [129.4, -108.3], [131.7, -110.8],
      [134.1, -113.4], [136.5, -116.0], [138.8, -118.6], [141.2, -121.2],
      [143.6, -123.8], [145.9, -126.4], [148.3, -129.0], [150.7, -131.6],
      [153.0, -134.2], [155.7, -136.4], [158.8, -138.1], [162.2, -139.0],
      [165.7, -139.1], [169.1, -138.5], [172.3, -137.2], [175.2, -135.2],
      [177.5, -132.6], [179.3, -129.6], [180.5, -126.3], [181.5, -122.9],
      [182.4, -119.6], [183.4, -116.2], [184.4, -112.8], [185.4, -109.5],
      [186.4, -106.1], [187.4, -102.7], [188.4, -99.4], [189.4, -96.0],
      [190.4, -92.6], [191.4, -89.3], [192.4, -85.9], [193.3, -82.5],
      [193.6, -79.0], [193.1, -75.6], [192.4, -72.1], [191.6, -68.7],
      [190.9, -65.3], [190.2, -61.8], [189.4, -58.4], [188.7, -55.0],
      [187.9, -51.6], [187.2, -48.1], [186.4, -44.7], [185.7, -41.3],
      [185.0, -37.8], [184.2, -34.4], [183.5, -31.0], [182.7, -27.6],
      [182.0, -24.1], [181.2, -20.7], [180.5, -17.3], [179.3, -14.0],
      [177.5, -11.0], [175.6, -8.0], [173.7, -5.1], [171.8, -2.1],
      [170.0, 0.9], [168.1, 3.8], [166.2, 6.8], [164.3, 9.8],
      [162.5, 12.7], [160.6, 15.7], [158.7, 18.7], [157.1, 21.8],
      [156.2, 25.1], [156.0, 28.6], [156.6, 32.1], [157.5, 35.5],
      [158.4, 38.9], [159.3, 42.3], [160.2, 45.6], [161.1, 49.0],
      [162.0, 52.4], [162.9, 55.8], [163.8, 59.2], [164.7, 62.6],
      [165.6, 66.0], [166.5, 69.4], [167.2, 72.8], [167.2, 76.3],
      [166.4, 79.7], [165.3, 83.1], [164.2, 86.4], [163.1, 89.7],
      [162.0, 93.0], [160.9, 96.4], [159.8, 99.7], [158.7, 103.0],
      [157.6, 106.3], [156.4, 109.7], [155.3, 113.0], [154.2, 116.3],
      [153.1, 119.7], [152.0, 123.0], [150.9, 126.3], [149.8, 129.6],
      [148.6, 133.0], [147.0, 136.1], [144.8, 138.8], [142.6, 141.5],
      [140.3, 144.2], [138.1, 146.9], [135.8, 149.6], [133.6, 152.2],
      [131.3, 154.9], [129.1, 157.6], [126.8, 160.3], [124.6, 163.0],
      [122.3, 165.7], [120.1, 168.4], [117.8, 171.1], [115.6, 173.8],
      [113.3, 176.5], [111.0, 179.1], [108.6, 181.7], [105.8, 183.7],
      [102.5, 185.0], [99.1, 185.6], [95.6, 185.8], [92.1, 186.0],
      [88.6, 186.2], [85.1, 186.4], [81.6, 186.6], [78.1, 186.7],
      [74.6, 186.9], [71.1, 187.1], [67.6, 187.3], [64.1, 187.5],
      [60.6, 187.6], [57.1, 187.8], [53.6, 188.0], [50.0, 188.2],
      [46.5, 188.4], [43.0, 188.5], [39.5, 188.7], [36.0, 188.9],
      [32.5, 189.1], [29.0, 189.3], [25.5, 189.4], [22.0, 189.6],
      [18.5, 189.8], [15.0, 190.0], [11.5, 189.8], [8.0, 189.6],
      [4.5, 189.4], [1.0, 189.2], [-2.5, 189.0], [-6.0, 188.8],
      [-9.5, 188.6], [-13.0, 188.4], [-16.5, 188.2], [-20.0, 188.0],
      [-23.5, 187.7], [-27.0, 187.5], [-30.5, 187.3], [-34.0, 187.1],
      [-37.5, 186.9], [-41.0, 186.7], [-44.5, 186.5], [-48.0, 186.3],
      [-51.5, 186.1], [-55.0, 185.9], [-58.5, 185.7], [-62.0, 185.5],
      [-65.5, 185.3], [-69.0, 185.1], [-72.5, 184.9], [-76.0, 184.6],
      [-79.5, 184.4], [-83.0, 184.0], [-86.3, 182.8], [-89.3, 180.9],
      [-92.0, 178.7], [-94.8, 176.6], [-97.5, 174.4], [-100.2, 172.2],
      [-103.0, 170.0], [-105.7, 167.8], [-108.5, 165.6], [-111.2, 163.4],
      [-113.9, 161.2], [-116.7, 159.1], [-119.8, 157.4], [-123.1, 156.2],
      [-126.4, 155.1], [-129.7, 153.9], [-133.0, 152.7], [-136.3, 151.6],
      [-139.6, 150.4], [-142.9, 149.2], [-146.2, 148.1], [-149.6, 146.9],
      [-152.8, 145.5], [-155.6, 143.4], [-157.9, 140.8], [-159.9, 137.9],
      [-161.9, 135.1], [-163.9, 132.2], [-165.9, 129.3], [-167.9, 126.4],
      [-169.9, 123.6], [-172.0, 120.7], [-174.0, 117.8], [-175.9, 114.9],
      [-177.3, 111.7], [-178.0, 108.2], [-178.0, 104.7], [-178.1, 101.2],
      [-178.1, 97.7], [-178.1, 94.2], [-178.1, 90.7], [-178.2, 87.2]
    ],
  },
};

/** Control points of a circuit definition as [{x, z}, ...]. */
export function defPoints(def) {
  if (def.points) return def.points.map(([x, z]) => ({ x, z }));
  return def.polar.map(([deg, r]) => {
    const a = (deg * Math.PI) / 180;
    return { x: Math.cos(a) * r, z: Math.sin(a) * r };
  });
}

/** Colours used for the three sector lines on the circuit maps. */
export const SECTOR_COLORS = ["#ff2e4d", "#ffcf4d", "#00e5ff"];

const THEME = {
  coast: {
    skyTop: "#2f92e0", skyBottom: "#c8e9ff",
    fog: "#a9d4f2", fogNear: 300, fogFar: 1250,
    ground: "#43a06a", groundFar: "#2d7a52",
    water: "#1878c4",
    road: "#2b2d33", line: "#f2f4f8",
    wall: "#e9edf2", wallAccent: "#ff2e4d",
    kerbA: "#ff2e4d", kerbB: "#f5f7fa",
    sun: "#fff2d4", sunIntensity: 1.9, ambient: 0.7,
    hemiSky: "#bfe4ff", hemiGround: "#57a06d",
    ambientColor: "#d6ecff",
  },
  city: {
    skyTop: "#04050f", skyBottom: "#241448",
    fog: "#0d0c22", fogNear: 155, fogFar: 740,
    ground: "#10121c", groundFar: "#0a0c14",
    water: "#070c1a",
    road: "#191b22", line: "#e8ecf5",
    wall: "#141827", wallAccent: "#00e5ff",
    kerbA: "#00e5ff", kerbB: "#f5f7fa",
    sun: "#9db2ff", sunIntensity: 1.6, ambient: 0.85,
    hemiSky: "#564aa8", hemiGround: "#151827",
    ambientColor: "#7d74dd",
    neon: true,
    stars: true,
  },
  mountain: {
    skyTop: "#6ba3d8", skyBottom: "#dceaf6",
    fog: "#b6cfe4", fogNear: 270, fogFar: 1150,
    ground: "#456e49", groundFar: "#355740",
    water: "#2f5f80",
    road: "#33363c", line: "#f2f4f8",
    wall: "#8d939b", wallAccent: "#b6ff3d",
    kerbA: "#ff2e4d", kerbB: "#f5f7fa",
    sun: "#fff6e2", sunIntensity: 1.8, ambient: 0.68,
    hemiSky: "#d6e8f7", hemiGround: "#55714f",
    ambientColor: "#dcebf7",
  },
};

// --- small helpers -----------------------------------------------------------
function polarToVec(deg, radius) {
  const a = (deg * Math.PI) / 180;
  return new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius);
}

/** Speckled gravel used for the run-off areas beside the circuit. */
function makeGravelTexture(base = "#b7a179") {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const shade = Math.random();
    const v = shade > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.05 + Math.random() * 0.14})`;
    const r = Math.random() * 2.2 + 0.6;
    ctx.beginPath();
    ctx.arc(Math.random() * size, Math.random() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function noiseCanvas(size, base, spots, alpha) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < spots; i++) {
    const v = Math.random();
    ctx.fillStyle = `rgba(${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${v > 0.5 ? 255 : 0},${alpha})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  return canvas;
}

function makeRoadTexture(theme) {
  const w = 256, h = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = theme.road;
  ctx.fillRect(0, 0, w, h);

  // asphalt grain
  for (let i = 0; i < 9000; i++) {
    const g = Math.random() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${g},${g},${g},0.045)`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
  }

  // rubbered-in racing line
  const grad = ctx.createLinearGradient(w * 0.28, 0, w * 0.72, 0);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.5, "rgba(0,0,0,0.28)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // white edge lines
  ctx.fillStyle = theme.line;
  ctx.fillRect(8, 0, 7, h);
  ctx.fillRect(w - 15, 0, 7, h);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  return tex;
}

function makeCheckerTexture(cols = 10, rows = 2) {
  const w = 512, h = 64;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const cw = w / cols, ch = h / rows;
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      ctx.fillStyle = (x + y) % 2 ? "#0b0c10" : "#f6f7fb";
      ctx.fillRect(x * cw, y * ch, cw, ch);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeSkyTexture(top, bottom) {
  const canvas = document.createElement("canvas");
  canvas.width = 8;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.55, bottom);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 8, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildRibbon(samples, offsetA, offsetB, y, vRepeat) {
  const n = samples.length;
  const positions = new Float32Array((n + 1) * 2 * 3);
  const uvs = new Float32Array((n + 1) * 2 * 2);
  const indices = [];

  const put = (i, off) => {
    const p = samples[i % n];
    const t = samples[(i + 1) % n].clone().sub(samples[(i + n - 1) % n]).normalize();
    const right = new THREE.Vector3().crossVectors(t, UP).normalize();
    return p.clone().addScaledVector(right, off).setY(y);
  };

  for (let i = 0; i <= n; i++) {
    const a = put(i, offsetA);
    const b = put(i, offsetB);
    const vi = i * 6;
    positions[vi] = a.x; positions[vi + 1] = a.y; positions[vi + 2] = a.z;
    positions[vi + 3] = b.x; positions[vi + 4] = b.y; positions[vi + 5] = b.z;
    const ui = i * 4;
    uvs[ui] = 0; uvs[ui + 1] = (i / n) * vRepeat;
    uvs[ui + 2] = 1; uvs[ui + 3] = (i / n) * vRepeat;
    if (i < n) {
      const k = i * 2;
      indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

// ===========================================================================
// Track
// ===========================================================================
export class Track {
  constructor(def) {
    this.def = def;
    this.id = def.id;
    this.theme = THEME[def.theme];
    this.halfWidth = def.roadWidth / 2;
    this.maxOffset = this.halfWidth + 3.2;   // wall line
    this.wallOffset = this.halfWidth + 4.6;
    this.laps = def.laps;

    const points = defPoints(def).map((p) => new THREE.Vector3(p.x, 0, p.z));
    this.curve = new THREE.CatmullRomCurve3(points, true, "centripetal", 0.5);

    this.N = 1200;
    this.samples = this.curve.getSpacedPoints(this.N);
    this.samples.pop(); // last duplicates the first for a closed curve

    this.tangents = [];
    this.rights = [];
    this.curvature = [];

    for (let i = 0; i < this.N; i++) {
      const prev = this.samples[(i + this.N - 1) % this.N];
      const next = this.samples[(i + 1) % this.N];
      const t = next.clone().sub(prev).normalize();
      this.tangents.push(t);
      this.rights.push(new THREE.Vector3().crossVectors(t, UP).normalize());
      this.curvature.push(0);
    }

    // curvature (1 / radius) using a wide baseline, then smoothed
    const raw = [];
    for (let i = 0; i < this.N; i++) {
      const a = this.samples[(i + this.N - 4) % this.N];
      const b = this.samples[i];
      const c = this.samples[(i + 4) % this.N];
      const ab = a.distanceTo(b), bc = b.distanceTo(c), ca = c.distanceTo(a);
      const cross = (b.x - a.x) * (c.z - b.z) - (b.z - a.z) * (c.x - b.x);
      const denom = ab * bc * ca;
      raw.push(denom > 0.0001 ? Math.abs(2 * cross) / denom : 0);
    }
    const win = 6;
    for (let i = 0; i < this.N; i++) {
      let sum = 0, count = 0;
      for (let k = -win; k <= win; k++) {
        const idx = (i + k + this.N) % this.N;
        sum += raw[idx]; count++;
      }
      this.curvature[i] = sum / count;
    }

    this.length = this.curve.getLength();

    // minimap bounds
    const box = new THREE.Box3().setFromPoints(this.samples);
    this.mapBounds = box;
  }

  // ---- sampling ------------------------------------------------------------
  sampleAt(progress) {
    const p = ((progress % 1) + 1) % 1;
    const f = p * this.N;
    const i = Math.floor(f) % this.N;
    const frac = f - Math.floor(f);
    return { i, frac, point: this.samples[i], tangent: this.tangents[i], right: this.rights[i] };
  }

  pointAt(progress, lateral = 0) {
    const s = this.sampleAt(progress);
    const next = this.samples[(s.i + 1) % this.N];
    const p = s.point.clone().lerp(next, s.frac);
    if (lateral) {
      const t = this.tangents[s.i].clone().lerp(this.tangents[(s.i + 1) % this.N], s.frac).normalize();
      const r = new THREE.Vector3().crossVectors(t, UP).normalize();
      p.addScaledVector(r, lateral);
    }
    return p;
  }

  tangentAt(progress) {
    const s = this.sampleAt(progress);
    return this.tangents[s.i].clone().lerp(this.tangents[(s.i + 1) % this.N], s.frac).normalize();
  }

  curvatureAt(progress) {
    const p = ((progress % 1) + 1) % 1;
    return this.curvature[Math.floor(p * this.N) % this.N];
  }

  // Nearest point on the racing line. `hint` keeps the search local and cheap.
  nearest(pos, hint = 0) {
    let best = -1, bestDist = Infinity;
    const search = (from, to) => {
      for (let k = from; k <= to; k++) {
        const i = ((k % this.N) + this.N) % this.N;
        const s = this.samples[i];
        const d = (pos.x - s.x) ** 2 + (pos.z - s.z) ** 2;
        if (d < bestDist) { bestDist = d; best = i; }
      }
    };
    search(hint - 90, hint + 90);
    if (bestDist > 60 * 60) {          // lost the line -> full scan
      bestDist = Infinity;
      search(0, this.N - 1);
    }

    const i = best;
    const p = this.samples[i];
    const t = this.tangents[i];
    const along = (pos.x - p.x) * t.x + (pos.z - p.z) * t.z;
    const progress = (((i + along / (this.length / this.N)) / this.N) % 1 + 1) % 1;

    const r = this.rights[i];
    const lateral = (pos.x - p.x) * r.x + (pos.z - p.z) * r.z;
    return { index: i, progress, lateral, point: p, tangent: t, right: r, distance: Math.sqrt(bestDist) };
  }

  isOnRoad(lateral) {
    return Math.abs(lateral) <= this.halfWidth + 1.2;
  }
}

// ===========================================================================
// Scene construction
// ===========================================================================
export function buildTrackScene(scene, track) {
  const theme = track.theme;
  const group = new THREE.Group();
  scene.add(group);

  // sky dome
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(1400, 32, 20),
    new THREE.MeshBasicMaterial({
      map: makeSkyTexture(theme.skyTop, theme.skyBottom),
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
    })
  );
  sky.name = "sky";
  scene.add(sky);

  scene.fog = new THREE.Fog(theme.fog, theme.fogNear, theme.fogFar);
  scene.background = new THREE.Color(theme.fog);

  // stars at night
  if (theme.stars) {
    const starGeo = new THREE.BufferGeometry();
    const starPos = [];
    for (let i = 0; i < 900; i++) {
      const v = new THREE.Vector3().setFromSphericalCoords(
        1250, Math.acos(Math.random() * 0.9), Math.random() * Math.PI * 2
      );
      if (v.y > 40) starPos.push(v.x, v.y, v.z);
    }
    starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
    const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({
      color: 0xffffff, size: 3.4, sizeAttenuation: true, fog: false, transparent: true, opacity: 0.85,
    }));
    scene.add(stars);
  }

  // ---- lighting -----------------------------------------------------------
  const hemi = new THREE.HemisphereLight(theme.hemiSky, theme.hemiGround, theme.ambient);
  scene.add(hemi);

  const ambient = new THREE.AmbientLight(theme.ambientColor, theme.ambient * 0.35);
  scene.add(ambient);

  const sun = new THREE.DirectionalLight(theme.sun, theme.sunIntensity);
  sun.position.set(260, 380, 180);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 10;
  sun.shadow.camera.far = 900;
  const d = 140;
  sun.shadow.camera.left = -d;
  sun.shadow.camera.right = d;
  sun.shadow.camera.top = d;
  sun.shadow.camera.bottom = -d;
  sun.shadow.bias = -0.0009;
  scene.add(sun);
  scene.add(sun.target);

  // ---- ground -------------------------------------------------------------
  const groundTex = new THREE.CanvasTexture(noiseCanvas(256, theme.ground, 5200, 0.06));
  groundTex.wrapS = groundTex.wrapT = THREE.RepeatWrapping;
  groundTex.repeat.set(60, 60);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(1500, 64),
    new THREE.MeshStandardMaterial({ map: groundTex, color: theme.ground, roughness: 0.95, metalness: 0 })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.14;
  ground.receiveShadow = true;
  scene.add(ground);

  // sea / void beyond the ground disc — true planar reflection
  const water = new Reflector(new THREE.PlaneGeometry(9000, 9000), {
    color: theme.water,
    textureWidth: 1024,
    textureHeight: 1024,
    clipBias: 0.003,
    multisample: 2,
  });
  water.rotation.x = -Math.PI / 2;
  water.position.y = -1.4;
  scene.add(water);

  // ---- road ---------------------------------------------------------------
  const roadGeo = buildRibbon(track.samples, -track.halfWidth, track.halfWidth, 0.02, Math.round(track.length / 12));
  const roadTex = makeRoadTexture(theme);
  const road = new THREE.Mesh(
    roadGeo,
    new THREE.MeshStandardMaterial({
      map: roadTex, roughness: 0.82, metalness: 0.05,
      envMapIntensity: 0.5, normalScale: new THREE.Vector2(0.6, 0.6),
    })
  );
  road.receiveShadow = true;
  group.add(road);

  // ---- gravel run-off (the pale aggregate strip beside every F1 circuit) ---
  const gravelTex = makeGravelTexture(theme.gravel);
  gravelTex.repeat.set(Math.round(track.length / 14), 6);
  const gravelMat = new THREE.MeshStandardMaterial({
    map: gravelTex, color: "#ffffff", roughness: 1, metalness: 0,
  });
  const gravelInner = track.halfWidth + 0.05;
  const gravelOuter = track.wallOffset + 15;
  for (const [a, b] of [
    [gravelInner, gravelOuter],
    [-gravelOuter, -gravelInner],
  ]) {
    const band = new THREE.Mesh(
      buildRibbon(track.samples, a, b, 0.0, Math.round(track.length / 14)),
      gravelMat
    );
    band.receiveShadow = true;
    group.add(band);
  }

  // start / finish strip
  const checker = new THREE.Mesh(
    new THREE.PlaneGeometry(track.def.roadWidth, 3.4),
    new THREE.MeshStandardMaterial({ map: makeCheckerTexture(16, 2), roughness: 0.7 })
  );
  const startT = track.tangents[0];
  checker.position.copy(track.samples[0]).setY(0.06);
  checker.rotation.x = -Math.PI / 2;
  checker.rotation.z = Math.atan2(-startT.x, -startT.z);
  group.add(checker);

  // ---- kerbs on the corners ------------------------------------------------
  const kerbA = [], kerbB = [];
  for (let i = 0; i < track.N; i++) {
    if (track.curvature[i] < 0.0035) continue;
    const segA = track.samples[i];
    const segB = track.samples[(i + 1) % track.N];
    const t0 = track.tangents[i];
    const t1 = track.tangents[(i + 1) % track.N];
    const r = track.rights[i];
    // positive Y rotation = left hand turn -> kerb sits on the inside
    const crossY = t0.z * t1.x - t0.x * t1.z;
    const side = crossY > 0 ? -1 : 1;
    const target = Math.floor(i / 4) % 2 ? kerbA : kerbB;
    const a0 = segA.clone().addScaledVector(r, side * (track.halfWidth - 0.1)).setY(0.07);
    const a1 = segA.clone().addScaledVector(r, side * (track.halfWidth + 1.7)).setY(0.07);
    const b0 = segB.clone().addScaledVector(r, side * (track.halfWidth - 0.1)).setY(0.07);
    const b1 = segB.clone().addScaledVector(r, side * (track.halfWidth + 1.7)).setY(0.07);
    target.push(a0, b0, a1, a1, b0, b1);
  }
  const addKerb = (verts, color) => {
    if (!verts.length) return;
    const geo = new THREE.BufferGeometry().setFromPoints(verts);
    geo.computeVertexNormals();
    group.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color, roughness: 0.6, side: THREE.DoubleSide,
    })));
  };
  addKerb(kerbA, theme.kerbA);
  addKerb(kerbB, theme.kerbB);

  // ---- walls --------------------------------------------------------------
  const buildWall = (side) => {
    const off = side * track.wallOffset;
    const n = track.N;
    const positions = new Float32Array((n + 1) * 2 * 3);
    const uvs = new Float32Array((n + 1) * 2 * 2);
    const indices = [];
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const p = track.samples[idx].clone().addScaledVector(track.rights[idx], off);
      const vi = i * 6;
      positions[vi] = p.x; positions[vi + 1] = -0.06; positions[vi + 2] = p.z;
      positions[vi + 3] = p.x; positions[vi + 4] = 2.8; positions[vi + 5] = p.z;
      const ui = i * 4;
      uvs[ui] = (i / 8) % 1; uvs[ui + 1] = 0;
      uvs[ui + 2] = (i / 8) % 1; uvs[ui + 3] = 1;
      if (i < n) {
        const k = i * 2;
        if (side > 0) indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
        else indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    const wall = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: theme.wall, roughness: 0.55, metalness: 0.15, side: THREE.DoubleSide,
    }));
    wall.castShadow = false;
    wall.receiveShadow = true;
    group.add(wall);
  };
  buildWall(1);
  buildWall(-1);

  // thin cap on top of each barrier (nothing spans over the track)
  for (const side of [1, -1]) {
    const cap = new THREE.Mesh(
      buildRibbon(
        track.samples,
        side * (track.wallOffset - 0.45),
        side * (track.wallOffset + 0.45),
        2.85,
        1
      ),
      new THREE.MeshStandardMaterial({
        color: theme.wallAccent, roughness: 0.5, side: THREE.DoubleSide,
        emissive: theme.neon ? theme.wallAccent : "#000000",
        emissiveIntensity: theme.neon ? 2.4 : 0,
      })
    );
    group.add(cap);
  }

  // glowing guide strip along the base of each barrier (dark themes only)
  if (theme.neon) {
    for (const side of [1, -1]) {
      const strip = new THREE.Mesh(
        buildRibbon(track.samples,
          side * (track.wallOffset - 0.18),
          side * (track.wallOffset + 0.18), 0.55, 1),
        new THREE.MeshBasicMaterial({
          color: side > 0 ? "#00e5ff" : "#ff2e4d", side: THREE.DoubleSide,
        })
      );
      group.add(strip);
    }
  }

  // ---- start gantry -------------------------------------------------------
  const gantry = new THREE.Group();
  const pillarMat = new THREE.MeshStandardMaterial({ color: "#161a24", roughness: 0.5, metalness: 0.5 });
  for (const side of [-1, 1]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 11, 1.4), pillarMat);
    pillar.position.set(side * (track.wallOffset + 1.2), 5.5, 0);
    pillar.castShadow = true;
    gantry.add(pillar);
  }
  const beam = new THREE.Mesh(
    new THREE.BoxGeometry(track.wallOffset * 2 + 4, 2.6, 1.6),
    new THREE.MeshStandardMaterial({ color: "#0d0f16", roughness: 0.4, metalness: 0.4 })
  );
  beam.position.y = 11;
  gantry.add(beam);
  const banner = new THREE.Mesh(
    new THREE.PlaneGeometry(track.wallOffset * 2 + 2, 2),
    new THREE.MeshBasicMaterial({ color: theme.wallAccent, side: THREE.DoubleSide })
  );
  banner.position.set(0, 7.6, 0.9);
  gantry.add(banner);
  const p0 = track.samples[0], p0t = track.tangents[0];
  gantry.position.copy(p0);
  gantry.rotation.y = Math.atan2(p0t.x, p0t.z);
  group.add(gantry);

  // ---- scenery ------------------------------------------------------------
  // Distance from a world position to the nearest point of ANY part of the
  // circuit. On tight circuits an object placed 90m to the side of one
  // corner can easily land on top of the next corner, so every scenery
  // item validates against the whole loop, not just its anchor sample.
  const clearance = (x, z) => {
    let best = Infinity;
    for (let i = 0; i < track.N; i++) {
      const s = track.samples[i];
      const dx = s.x - x, dz = s.z - z;
      const d = dx * dx + dz * dz;
      if (d < best) best = d;
      if (best < 1) return 0;
    }
    return Math.sqrt(best);
  };

  const place = (mesh, minOff, maxOff, y = 0, margin = 0) => {
    // margin = extra clearance the object's footprint needs beyond the wall
    const need = track.wallOffset + margin;
    for (let attempt = 0; attempt < 40; attempt++) {
      const i = Math.floor(Math.random() * track.N);
      const side = Math.random() > 0.5 ? 1 : -1;
      const off = side * (minOff + Math.random() * (maxOff - minOff));
      const p = track.samples[i].clone().addScaledVector(track.rights[i], off);
      if (clearance(p.x, p.z) < need) continue;   // would overlap the road
      mesh.position.set(p.x, y, p.z);
      mesh.rotation.y = Math.random() * Math.PI * 2;
      group.add(mesh);
      return mesh;
    }
    return null;   // no clear spot found — skip this item rather than block the track
  };

  const trunkMat = new THREE.MeshStandardMaterial({ color: "#5b4331", roughness: 0.95 });
  const rockMat = new THREE.MeshStandardMaterial({ color: "#7a7f87", roughness: 1 });
  // foliage shades so groves are not one flat colour
  const leafVariants = ["#25945a", "#3fb56e", "#177a48", "#59c17f", "#2f8f4f"];
  const pineVariants = ["#1c5c37", "#277247", "#155232", "#2f8256"];

  // ---- trackside lighting --------------------------------------------------
  // Every circuit gets lamp posts with emissive heads; dark/neon themes also
  // get fake additive light pools on the tarmac plus a handful of real
  // PointLights (r160 physical units need a large intensity) so the road is
  // actually readable at night.
  const dark = !!theme.neon;
  const lampGlow = dark ? "#cfe6ff" : "#ffe6b8";
  const poolColor = dark ? "#8fd8ff" : "#ffd9a0";
  const poleMat = new THREE.MeshStandardMaterial({
    color: dark ? "#1b2030" : "#3c4149", roughness: 0.6, metalness: 0.5,
  });
  const headMat = new THREE.MeshStandardMaterial({
    color: "#0c0e14", emissive: lampGlow, emissiveIntensity: dark ? 4.5 : 2.6,
    roughness: 0.4,
  });

  // radial gradient sprite used as a fake pool of light on the road surface
  const poolTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, "rgba(255,255,255,0.95)");
    grad.addColorStop(0.45, "rgba(255,255,255,0.32)");
    grad.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const lampStep = dark ? 26 : 46;      // metres between lamp posts
  const lampCount = Math.max(8, Math.round(track.length / lampStep));
  const realLights = [];
  for (let k = 0; k < lampCount; k++) {
    const i = Math.floor((k * track.N) / lampCount) % track.N;
    const side = k % 2 ? 1 : -1;
    const base = track.samples[i].clone()
      .addScaledVector(track.rights[i], side * (track.wallOffset + 3.2));

    const post = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.4, 9, 7), poleMat);
    pole.position.y = 4.5;
    post.add(pole);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.3, 0.3), poleMat);
    arm.position.set(-side * 1.5, 8.8, 0);
    post.add(arm);
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.5, 0.9), headMat);
    head.position.set(-side * 2.9, 8.6, 0);
    post.add(head);
    post.position.copy(base);
    post.rotation.y = Math.atan2(track.tangents[i].x, track.tangents[i].z);
    group.add(post);

    // fake pool of light spilling onto the tarmac
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(26, 34),
      new THREE.MeshBasicMaterial({
        map: poolTex, color: poolColor, transparent: true,
        blending: THREE.AdditiveBlending, depthWrite: false, opacity: dark ? 0.5 : 0.22,
      })
    );
    pool.rotation.x = -Math.PI / 2;
    const poolPos = track.samples[i].clone()
      .addScaledVector(track.rights[i], side * (track.wallOffset - 7));
    pool.position.set(poolPos.x, 0.12, poolPos.z);
    group.add(pool);

    // a few genuine point lights spread around the lap (perf budget:
    // forward rendering evaluates every light against every fragment)
    if (dark && k % Math.ceil(lampCount / 6) === 0 && realLights.length < 6) {
      const pl = new THREE.PointLight(lampGlow, 900, 130, 2);
      pl.position.set(base.x - side * 2.9 * Math.cos(post.rotation.y), 8.4,
        base.z + side * 2.9 * Math.sin(post.rotation.y));
      group.add(pl);
      realLights.push(pl);
    }
  }

  if (theme.neon) {
    // ---- city skyline -----------------------------------------------------
    const neonColors = ["#ff2e4d", "#00e5ff", "#b06bff", "#ffcf4d", "#b6ff3d"];
    for (let i = 0; i < 70; i++) {
      const h = 40 + Math.random() * 190;
      const w = 18 + Math.random() * 26;
      const color = neonColors[Math.floor(Math.random() * neonColors.length)];
      const tower = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, w),
        new THREE.MeshStandardMaterial({
          color: "#0a0c15", roughness: 0.35, metalness: 0.6,
          emissive: color, emissiveIntensity: 0.18,
        })
      );
      // window bands
      const band = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.6, h * 0.86, w + 0.6),
        new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.12 })
      );
      tower.add(band);
      place(tower, 90, 460, h / 2 - 1, w * 0.75 + 14);
    }
    for (let i = 0; i < 26; i++) {
      const h = 12 + Math.random() * 20;
      const lamp = new THREE.Mesh(
        new THREE.BoxGeometry(1, h, 1),
        new THREE.MeshBasicMaterial({ color: i % 2 ? "#00e5ff" : "#ff2e4d" })
      );
      place(lamp, track.wallOffset + 7, track.wallOffset + 16, h / 2, 3);
    }
  } else if ((track.def && track.def.theme) === "mountain") {
    // ---- alpine -----------------------------------------------------------
    for (let i = 0; i < 130; i++) {
      const s = 0.7 + Math.random() * 1.5;
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.4 * s, 0.55 * s, 3 * s, 6), trunkMat);
      trunk.position.y = 1.5 * s;
      const crownCol = pineVariants[Math.floor(Math.random() * pineVariants.length)];
      const crown = new THREE.Mesh(new THREE.ConeGeometry(2.6 * s, 8 * s, 7),
        new THREE.MeshStandardMaterial({ color: crownCol, roughness: 0.9 }));
      crown.position.y = 6 * s;
      tree.add(trunk, crown);
      place(tree, track.wallOffset + 8, track.wallOffset + 90);
    }
    for (let i = 0; i < 90; i++) {
      const s = 1 + Math.random() * 3;
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
      rock.scale.y = 0.65;
      place(rock, track.wallOffset + 6, track.wallOffset + 70, s * 0.3);
    }
    // distant peaks
    const peakMat = new THREE.MeshStandardMaterial({ color: "#7d8894", roughness: 1 });
    const snowMat = new THREE.MeshStandardMaterial({ color: "#f4f8fb", roughness: 0.85 });
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + Math.random() * 0.2;
      const dist = 760 + Math.random() * 320;
      const h = 240 + Math.random() * 260;
      const peak = new THREE.Mesh(new THREE.ConeGeometry(190 + Math.random() * 120, h, 6), peakMat);
      peak.position.set(Math.cos(a) * dist, h / 2 - 20, Math.sin(a) * dist);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(70, h * 0.3, 6), snowMat);
      cap.position.y = h * 0.35;
      peak.add(cap);
      group.add(peak);
    }
  } else {
    // ---- coast ------------------------------------------------------------
    for (let i = 0; i < 90; i++) {
      const s = 0.8 + Math.random() * 0.8;
      const palm = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.32 * s, 0.5 * s, 9 * s, 6), trunkMat);
      trunk.position.y = 4.5 * s;
      trunk.rotation.z = (Math.random() - 0.5) * 0.22;
      palm.add(trunk);
      for (let f = 0; f < 6; f++) {
        const frond = new THREE.Mesh(new THREE.ConeGeometry(1.1 * s, 6 * s, 4),
          new THREE.MeshStandardMaterial({
            color: leafVariants[Math.floor(Math.random() * leafVariants.length)],
            roughness: 0.9,
          }));
        frond.position.y = 9 * s;
        frond.rotation.z = Math.PI / 2.6;
        frond.rotation.y = (f / 6) * Math.PI * 2;
        frond.translateY(2.4 * s);
        palm.add(frond);
      }
      place(palm, track.wallOffset + 9, track.wallOffset + 80);
    }
    for (let i = 0; i < 70; i++) {
      const s = 0.6 + Math.random() * 2.4;
      const rock = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), rockMat);
      rock.scale.y = 0.6;
      place(rock, track.wallOffset + 5, track.wallOffset + 60, s * 0.25);
    }
    // beach umbrellas for flavour
    for (let i = 0; i < 24; i++) {
      const umb = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 4, 5),
        new THREE.MeshStandardMaterial({ color: "#e6e9ef" }));
      pole.position.y = 2;
      const top = new THREE.Mesh(new THREE.ConeGeometry(2.4, 1.3, 8),
        new THREE.MeshStandardMaterial({ color: i % 2 ? "#ff2e4d" : "#00e5ff", roughness: 0.8 }));
      top.position.y = 4.4;
      umb.add(pole, top);
      place(umb, track.wallOffset + 14, track.wallOffset + 46);
    }
  }

  // ---- tyre stacks + banners ----------------------------------------------
  // Bright stacked-tyre bundles sit just outside the barriers: they read as
  // authentic F1 run-off furniture and add pops of colour to every circuit.
  const tyreColors = ["#ff2e4d", "#ffcf4d", "#00e5ff", "#b6ff3d", "#f5f7fa"];
  const tyreMats = tyreColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 })
  );
  const tyreGeo = new THREE.TorusGeometry(0.75, 0.3, 8, 14);
  for (let b = 0; b < 34; b++) {
    const i = Math.floor((b * track.N) / 34);
    const side = b % 2 ? 1 : -1;
    const stack = new THREE.Group();
    const mat = tyreMats[b % tyreMats.length];
    const rows = 3 + Math.floor(Math.random() * 3);
    for (let r = 0; r < rows; r++) {
      const tyre = new THREE.Mesh(tyreGeo, mat);
      tyre.rotation.x = Math.PI / 2;
      tyre.position.y = 0.32 + r * 0.6;
      tyre.position.x = (Math.random() - 0.5) * 0.12;
      stack.add(tyre);
    }
    const cand = track.samples[i].clone()
      .addScaledVector(track.rights[i], side * (track.wallOffset + 2.2));
    if (clearance(cand.x, cand.z) < track.wallOffset + 1.4) continue;
    stack.position.set(cand.x, 0, cand.z);
    stack.rotation.y = Math.random() * Math.PI;
    group.add(stack);
  }

  // advertising boards running along short stretches of the barriers
  const boardColors = ["#00e5ff", "#ff2e4d", "#ffcf4d", "#b6ff3d", "#b06bff"];
  const boardMat = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide });
  for (let b = 0; b < 18; b++) {
    const i = Math.floor((b * track.N) / 18);
    const side = b % 3 === 0 ? -1 : 1;
    const len = 16;
    const c = boardColors[b % boardColors.length];
    const board = new THREE.Mesh(new THREE.BoxGeometry(len, 1.5, 0.3), boardMat(c));
    const cand = track.samples[i].clone()
      .addScaledVector(track.rights[i], side * (track.wallOffset + 1.1));
    if (clearance(cand.x, cand.z) < track.wallOffset + 0.8) continue;
    board.position.set(cand.x, 1.4, cand.z);
    board.rotation.y = Math.atan2(track.tangents[i].x, track.tangents[i].z) + Math.PI / 2;
    group.add(board);
  }

  // ---- grandstands + flags ------------------------------------------------
  const standMat = new THREE.MeshStandardMaterial({ color: "#1a1e2a", roughness: 0.7 });
  const seatColors = ["#ff2e4d", "#f5f7fa", "#00e5ff"];
  for (let s = 0; s < 3; s++) {
    const stand = new THREE.Group();
    const base = new THREE.Mesh(new THREE.BoxGeometry(58, 9, 14), standMat);
    base.position.y = 4.5;
    base.castShadow = true;
    stand.add(base);
    for (let r = 0; r < 5; r++) {
      const row = new THREE.Mesh(
        new THREE.BoxGeometry(56, 1.2, 2.2),
        new THREE.MeshStandardMaterial({ color: seatColors[r % seatColors.length], roughness: 0.85 })
      );
      row.position.set(0, 2 + r * 1.6, -5 + r * 2.3);
      stand.add(row);
    }
    const i = Math.floor((s * track.N) / 3);
    let p = null, gi = i;
    for (let a = 0; a < 30; a++) {
      const j = (i + Math.floor((a * track.N) / 30)) % track.N;
      const cand = track.samples[j].clone().addScaledVector(track.rights[j], track.wallOffset + 22);
      if (clearance(cand.x, cand.z) > track.wallOffset + 12) { p = cand; gi = j; break; }
    }
    if (!p) continue;
    stand.position.copy(p);
    stand.rotation.y = Math.atan2(-track.tangents[gi].z, track.tangents[gi].x);
    group.add(stand);
  }

  // start lights
  const lights = new THREE.Group();
  const lightMat = new THREE.MeshBasicMaterial({ color: "#2a0d12" });
  for (let i = 0; i < 5; i++) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.65, 14, 14), lightMat.clone());
    lamp.position.set(-4 + i * 2, 9.4, 1);
    lamp.name = "startlight";
    lights.add(lamp);
  }
  lights.position.copy(p0);
  lights.rotation.y = Math.atan2(p0t.x, p0t.z);
  group.add(lights);

  return { group, sun, sky, lights };
}

export function themeOf(track) {
  return THEME[track.def ? track.def.theme : track];
}
