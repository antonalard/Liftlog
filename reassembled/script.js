const imageDialog = document.querySelector('dialog');
const enlargedImage = imageDialog.querySelector('img');
const imageCaption = document.querySelector('#image-caption');
const imageViewport = imageDialog.querySelector('.image-viewport');
const zoomInButton = imageDialog.querySelector('.zoom-in');
const zoomOutButton = imageDialog.querySelector('.zoom-out');
const zoomStatus = imageDialog.querySelector('.zoom-status');
let fitWidth = 0;
let zoomFactor = 1;

function updateZoom(nextFactor) {
  const previousWidth = Number.parseFloat(enlargedImage.style.width) || fitWidth;
  const centerX = (imageViewport.scrollLeft + imageViewport.clientWidth / 2) / previousWidth;
  const centerY = (imageViewport.scrollTop + imageViewport.clientHeight / 2) / (enlargedImage.clientHeight || 1);
  const maximumFactor = Math.max(1, enlargedImage.naturalWidth / fitWidth);
  zoomFactor = Math.max(1, Math.min(nextFactor, maximumFactor));
  enlargedImage.style.width = `${fitWidth * zoomFactor}px`;
  imageViewport.scrollLeft = zoomFactor === 1 ? 0 : centerX * enlargedImage.clientWidth - imageViewport.clientWidth / 2;
  imageViewport.scrollTop = zoomFactor === 1 ? 0 : centerY * enlargedImage.clientHeight - imageViewport.clientHeight / 2;
  zoomOutButton.disabled = zoomFactor <= 1;
  zoomInButton.disabled = zoomFactor >= maximumFactor;
  zoomStatus.textContent = zoomFactor === 1 ? 'Fit to view' : `${Math.round(zoomFactor * 100)}% of fitted view${zoomFactor === maximumFactor ? ' · Original size' : ''}`;
}

function fitImage() {
  if (!imageDialog.open || !enlargedImage.naturalWidth) return;
  fitWidth = Math.min(imageViewport.clientWidth, enlargedImage.naturalWidth);
  updateZoom(1);
}

enlargedImage.addEventListener('load', fitImage);
window.addEventListener('resize', fitImage);
zoomInButton.addEventListener('click', () => updateZoom(zoomFactor * 2));
zoomOutButton.addEventListener('click', () => updateZoom(zoomFactor / 2));
imageDialog.querySelector('.original-size').addEventListener('click', () => updateZoom(enlargedImage.naturalWidth / fitWidth));
imageDialog.querySelector('.fit-image').addEventListener('click', () => updateZoom(1));
for (const imageButton of document.querySelectorAll('[data-image]')) {
  imageButton.addEventListener('click', () => {
    enlargedImage.src = imageButton.dataset.image;
    enlargedImage.alt = imageButton.querySelector('img').alt;
    imageCaption.textContent = imageButton.dataset.caption;
    imageDialog.showModal();
    imageDialog.querySelector('.close').focus();
    if (enlargedImage.complete && enlargedImage.naturalWidth) fitImage();
  });
}
imageDialog.querySelector('.close').addEventListener('click', () => imageDialog.close());
imageDialog.addEventListener('click', (event) => {
  if (event.target === imageDialog) {
    const bounds = imageDialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) imageDialog.close();
  }
});
