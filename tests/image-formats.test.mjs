import test from 'node:test';
import assert from 'node:assert/strict';
import {isThumbnailImagePath,isMemoryPhotoPath,canonicalUploadExtension} from '../utils/images/imageFormats.ts';
test('all common JPEG extensions render in thumbnails and memory moments',()=>{for(const ext of ['jpg','jpeg','jfif','JFiF','jpe','jif']){assert.equal(isThumbnailImagePath('owner/person/photo.'+ext),true);assert.equal(isMemoryPhotoPath('owner/person/photo.'+ext),true);}});
test('upload paths normalize JPEG filenames to .jpg',()=>{assert.equal(canonicalUploadExtension('photo.jfif','image/jpeg'),'jpg');assert.equal(canonicalUploadExtension('photo.jfif',''),'jpg');assert.equal(canonicalUploadExtension('unknown','image/jpeg'),'jpg');});
test('unsafe non-image uploads remain rejected',()=>{assert.equal(isThumbnailImagePath('file.pdf'),false);assert.equal(isMemoryPhotoPath('file.svg'),false);assert.equal(canonicalUploadExtension('file.jpg','application/pdf'),null);assert.equal(canonicalUploadExtension('file.pdf',''),null);});
