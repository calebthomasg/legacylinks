// Kazuhiko Arase's MIT-licensed QRCode, vendored from qrcode-terminal 0.12.0.
export default class QRCode {
  constructor(version:number, level:number);
  addData(text:string):void;
  make():void;
  getModuleCount():number;
  isDark(row:number,col:number):boolean;
}
