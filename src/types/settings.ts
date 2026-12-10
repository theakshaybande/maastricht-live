export type ThemeMode = 'dark' | 'light';

export type CoordinateFormat = 'decimal' | 'dms';

export interface UserSettings {
  coordinateFormat: CoordinateFormat;
  enforceMaastrichtBounds: boolean;
  show3DBuildings: boolean;
  showLandmarkMarkers: boolean;
}
