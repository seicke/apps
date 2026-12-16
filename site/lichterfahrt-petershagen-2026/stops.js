/**
 * Stations of the Lichterfahrt Petershagen 2026, in driving order.
 * Times are estimates for the head of the convoy (start 17:00, 10 km/h), km counted from the start.
 * Start/finish (S) and the roundabout (7) are passed twice: times, km and streets then hold one entry per pass.
 * `address` (start/finish only) is the route target in Google Maps instead of the coordinates.
 * `side: "left"` puts the label left of the circle, where it would run off the eastern edge of the map.
 */
/** Day of the drive, the only place it is set (the build fills it into the pages); the times are local times in Germany on this day */
export const DATE = '2026-12-13';

export const STOPS = [
  { id: 'S', name: 'Wiese Fahrzeugbau, Meßlingen', address: 'Wiese GmbH & Co. KG Fahrzeugbau u. Nutzfahrzeuge, Auf der Tappenau 15, 32469 Petershagen', streets: ['Feldkämpe, Meßlinger Dorfstraße, Öspersteg'], times: ['17:00', '19:32'], km: [0, 25.3], lat: 52.37333, lon: 8.90496 },
  { id: '1', name: 'Landgasthaus Rathert, Meßlingen', streets: [], times: ['17:06'], km: [1.1], lat: 52.378452, lon: 8.895583 },
  { id: '2', name: 'Dorfgemeinschaftshaus Maaslingen', streets: ['Schierenhorst, Maaslinger Straße, Vor der Heide, Maaslinger Grenzweg'], times: ['17:21'], km: [3.4], lat: 52.391884, lon: 8.908157 },
  { id: '3', name: 'Kriegerdenkmal Eldagsen', streets: ['Eldagser Dorfstraße'], times: ['17:37'], km: [6.1], lat: 52.389071, lon: 8.930765 },
  { id: '4', name: 'Eldagser Postweg (Knick)', streets: ['Eldagser Postweg, Schäferweg, Alter Postdamm'], times: ['17:44'], km: [7.4], lat: 52.386075, lon: 8.94782 },
  { id: '5', name: 'Zum Stillen Winkel', streets: [], times: ['18:03'], km: [10.5], lat: 52.413721, lon: 8.948249 },
  { id: '6', name: 'Apostelkirche Ovenstädt', side: 'left', streets: ['Westenfelder Straße, Ringstraße, Ovenstädter Straße'], times: ['18:18'], km: [13.0], lat: 52.417249, lon: 8.97459 },
  { id: '7', name: 'Kreisel Petershagen', side: 'left', streets: ['Kreisstraße, Bremer Straße', 'Meßlinger Straße, L 772, Südfelder Landstraße'], times: ['18:46', '18:58'], km: [17.6, 19.8], lat: 52.377504, lon: 8.965415 },
  { id: '8', name: 'Altstadt Petershagen', side: 'left', streets: ['Hauptstraße, Mindener Straße, Kreuzstraße, Nachtigallenstraße, Sparkassenstraße'], times: ['18:52'], km: [18.7], lat: 52.374077, lon: 8.97247 },
  { id: '9', name: 'Heisterholz (Südfelder Landstraße)', streets: [], times: ['19:14'], km: [22.4], lat: 52.369408, lon: 8.9288 },
  { id: '10', name: 'Südfelde', streets: ['Südfelder Dorfstraße, Nordholzer Straße, Auf der Tappenau'], times: ['19:26'], km: [24.3], lat: 52.36576, lon: 8.902948 },
];
