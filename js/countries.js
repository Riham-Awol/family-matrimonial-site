/* =========================================================
   Family — World countries (+ coords for the globe)
   ========================================================= */
const COUNTRIES = [
  "Afghanistan","Albania","Algeria","Angola","Argentina","Armenia","Australia","Austria","Azerbaijan",
  "Bahrain","Bangladesh","Belarus","Belgium","Benin","Bolivia","Bosnia and Herzegovina","Botswana","Brazil","Bulgaria","Burkina Faso","Burundi",
  "Cambodia","Cameroon","Canada","Chad","Chile","China","Colombia","Costa Rica","Croatia","Cuba","Cyprus","Czechia",
  "Democratic Republic of the Congo","Denmark","Djibouti","Dominican Republic",
  "Ecuador","Egypt","El Salvador","Eritrea","Estonia","Eswatini","Ethiopia",
  "Finland","France","Gabon","Gambia","Georgia","Germany","Ghana","Greece","Guatemala","Guinea",
  "Haiti","Honduras","Hungary","Iceland","India","Indonesia","Iran","Iraq","Ireland","Israel","Italy","Ivory Coast",
  "Jamaica","Japan","Jordan","Kazakhstan","Kenya","Kuwait","Kyrgyzstan","Laos","Latvia","Lebanon","Liberia","Libya","Lithuania","Luxembourg",
  "Madagascar","Malawi","Malaysia","Mali","Malta","Mauritania","Mauritius","Mexico","Moldova","Mongolia","Montenegro","Morocco","Mozambique","Myanmar",
  "Namibia","Nepal","Netherlands","New Zealand","Nicaragua","Niger","Nigeria","North Macedonia","Norway",
  "Oman","Pakistan","Palestine","Panama","Papua New Guinea","Paraguay","Peru","Philippines","Poland","Portugal","Qatar",
  "Republic of the Congo","Romania","Russia","Rwanda",
  "Saudi Arabia","Senegal","Serbia","Sierra Leone","Singapore","Slovakia","Slovenia","Somalia","South Africa","South Korea","South Sudan","Spain","Sri Lanka","Sudan","Sweden","Switzerland","Syria",
  "Taiwan","Tajikistan","Tanzania","Thailand","Togo","Trinidad and Tobago","Tunisia","Turkey","Turkmenistan",
  "Uganda","Ukraine","United Arab Emirates","United Kingdom","United States","Uruguay","Uzbekistan","Venezuela","Vietnam","Yemen","Zambia","Zimbabwe",
];

/* Approximate [latitude, longitude] for placing pins on the globe. */
const COUNTRY_COORDS = {
  "Ethiopia": [9.1, 40.5], "Kenya": [-0.02, 37.9], "Nigeria": [9.1, 8.7], "South Africa": [-30.6, 22.9],
  "Egypt": [26.8, 30.8], "Morocco": [31.8, -7.1], "Sudan": [12.9, 30.2], "Somalia": [5.2, 46.2], "Tanzania": [-6.4, 34.9], "Ghana": [7.9, -1.0], "Uganda": [1.4, 32.3],
  "Saudi Arabia": [23.9, 45.1], "United Arab Emirates": [23.4, 53.8], "Qatar": [25.4, 51.2], "Kuwait": [29.3, 47.5], "Turkey": [39.0, 35.2], "Iran": [32.4, 53.7], "Iraq": [33.2, 43.7], "Israel": [31.0, 34.9], "Jordan": [30.6, 36.2], "Lebanon": [33.9, 35.9], "Yemen": [15.6, 48.5],
  "India": [22.0, 79.0], "Pakistan": [30.4, 69.3], "Bangladesh": [23.7, 90.4], "Sri Lanka": [7.9, 80.8], "China": [35.9, 104.2], "Japan": [36.2, 138.3], "South Korea": [35.9, 127.8], "Indonesia": [-0.8, 113.9], "Malaysia": [4.2, 101.9], "Singapore": [1.35, 103.8], "Philippines": [12.9, 121.8], "Thailand": [15.9, 100.9], "Vietnam": [14.1, 108.3], "Nepal": [28.4, 84.1],
  "United Kingdom": [55.4, -3.4], "France": [46.2, 2.2], "Germany": [51.2, 10.5], "Italy": [41.9, 12.6], "Spain": [40.5, -3.7], "Netherlands": [52.1, 5.3], "Sweden": [60.1, 18.6], "Norway": [60.5, 8.5], "Russia": [61.5, 105.3], "Ukraine": [48.4, 31.2], "Poland": [51.9, 19.1], "Greece": [39.1, 21.8], "Portugal": [39.4, -8.2],
  "United States": [39.8, -98.6], "Canada": [56.1, -106.3], "Mexico": [23.6, -102.6], "Brazil": [-14.2, -51.9], "Argentina": [-38.4, -63.6], "Colombia": [4.6, -74.3], "Chile": [-35.7, -71.5], "Peru": [-9.2, -75.0],
  "Australia": [-25.3, 133.8], "New Zealand": [-40.9, 174.9],
};

/* Convert lat/lng to a point on a 2D globe of the given radius. Rotation spins
   around the polar axis (longitude); tilt rotates around the horizontal axis
   so the globe can be dragged up/down. Returns whether the point is on the
   near (visible) hemisphere. */
function latLngToGlobe(lat, lng, R, rotationDeg, tiltDeg) {
  const phi = (90 - lat) * Math.PI / 180;
  const theta = (lng + rotationDeg) * Math.PI / 180;
  const x = R * Math.sin(phi) * Math.sin(theta);
  let y = R * Math.cos(phi);
  let z = R * Math.sin(phi) * Math.cos(theta);
  if (tiltDeg) {
    const t = tiltDeg * Math.PI / 180, ct = Math.cos(t), st = Math.sin(t);
    const y2 = y * ct - z * st, z2 = y * st + z * ct;
    y = y2; z = z2;
  }
  return { x, y, z, front: z >= 0 };
}

/* Simplified continent outlines ([lat, lng] vertices, roughly closed) drawn on
   the sphere. Deliberately low-poly — recognisable shapes, cheap to reproject
   every animation frame. */
const CONTINENT_OUTLINES = [
  // Africa
  [[35,-6],[37,10],[33,22],[31,32],[24,35],[12,43],[11,51],[0,42],[-11,40],[-20,35],[-26,33],[-34,26],[-34,20],[-29,16],[-18,12],[-6,12],[4,9],[6,3],[5,-4],[10,-14],[15,-17],[21,-17],[28,-13],[35,-6]],
  // Europe
  [[36,-9],[43,-9],[48,-5],[50,1],[58,-6],[60,5],[64,11],[70,25],[66,30],[60,30],[55,38],[48,40],[45,34],[44,28],[41,20],[40,15],[44,9],[43,4],[40,0],[36,-6],[36,-9]],
  // Asia
  [[66,30],[70,60],[73,90],[76,110],[73,140],[66,170],[60,163],[55,142],[45,135],[40,128],[35,127],[30,122],[22,113],[10,107],[8,100],[13,98],[16,89],[8,77],[20,70],[25,60],[26,52],[30,48],[37,45],[41,44],[47,48],[50,40],[55,38],[60,30],[66,30]],
  // North America
  [[70,-160],[71,-130],[69,-95],[67,-65],[60,-64],[50,-56],[45,-60],[40,-70],[30,-80],[25,-80],[26,-97],[20,-97],[18,-104],[23,-110],[33,-118],[40,-124],[48,-124],[55,-131],[60,-148],[64,-165],[70,-160]],
  // South America
  [[11,-72],[6,-58],[0,-50],[-5,-35],[-13,-38],[-23,-42],[-30,-51],[-38,-57],[-46,-67],[-52,-69],[-50,-74],[-40,-74],[-30,-71],[-18,-70],[-8,-79],[0,-80],[7,-77],[11,-72]],
  // Australia
  [[-11,131],[-13,142],[-18,146],[-27,153],[-34,151],[-38,147],[-38,141],[-35,137],[-32,129],[-33,120],[-31,116],[-22,114],[-16,123],[-14,127],[-11,131]],
];
