export const states={registered:"Registered",ready:"Ready to activate",pair:"Waiting for phone",pending:"Confirm on device",active:"Activated",expired:"Code expired"};
export type RegisteredUnit={id:string;serial:string;label:string;state:keyof typeof states;operator:boolean;registered:string;activated:string|null;assigned:string|null};
export type Step={state:keyof typeof states|"invalid"|"unknown";serial:string;expires?:string;ticket?:string;pin?:string;match?:string;choices?:{id:string;name:string}[]};
