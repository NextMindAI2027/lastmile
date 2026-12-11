import qrcode from 'qrcode-generator';

qrcode.stringToBytes = value => Array.from(new TextEncoder().encode(value));

export default qrcode;
