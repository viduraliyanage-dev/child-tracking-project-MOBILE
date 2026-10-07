export type Role="parent"|"driver";
export type Student={id:string;name:string;age:number;className:string;parentName:string;parentEmail:string;parentUid?:string;driverId?:string;routeId?:string;accessStatus?:"active"|"revoked"|"pending";absentUntil?:number;status?:"boarded"|"waiting"};
export type Driver={id:string;name:string;phone:string;license:string;vehicle:string;routeId?:string;status:string};
export type Coordinate={lat:number;lng:number};
export type Route={id:string;name:string;start:string;destination:string;driverId?:string;stops:string[];startLocation?:Coordinate;destinationLocation?:Coordinate;routeLocations?:Coordinate[]};
export type LiveLocation={lat:number;lng:number;speed:number;heading:number;updatedAt:number};
export type SavedLocation=Coordinate&{updatedAt:number;accuracy?:number};
export type NurseryLocation=SavedLocation&{driverId:string;name:string};
