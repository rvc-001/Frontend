export const compressImage = async (file: File, maxWidthOrHeight: number = 1920, quality: number = 0.8): Promise<File> => {
  if (!file.type.startsWith('image/')) {
    return file; // Return original if not an image
  }
  
  // We don't compress GIFs or SVGs generally as they might lose animation or vector properties
  if (file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return file; 
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target?.result as string;
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // Calculate new dimensions
        if (width > height) {
          if (width > maxWidthOrHeight) {
            height = Math.round((height *= maxWidthOrHeight / width));
            width = maxWidthOrHeight;
          }
        } else {
          if (height > maxWidthOrHeight) {
            width = Math.round((width *= maxWidthOrHeight / height));
            height = maxWidthOrHeight;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          return resolve(file); // Fallback to original
        }
        
        ctx.drawImage(img, 0, 0, width, height);

        // Convert to WebP
        canvas.toBlob((blob) => {
          if (!blob) {
            return resolve(file); // Fallback
          }
          
          // Generate new filename with .webp extension
          const oldName = file.name;
          const lastDot = oldName.lastIndexOf('.');
          const baseName = lastDot !== -1 ? oldName.substring(0, lastDot) : oldName;
          const newName = `${baseName}.webp`;
          
          const newFile = new File([blob], newName, {
            type: 'image/webp',
            lastModified: Date.now(),
          });
          
          resolve(newFile);
        }, 'image/webp', quality);
      };
      
      img.onerror = (error) => {
        console.error('Image compression error', error);
        resolve(file); // Fallback on error
      };
    };
    
    reader.onerror = (error) => {
      console.error('File reading error', error);
      resolve(file); // Fallback on error
    };
  });
};

export const formatSize = (bytes: number): string => {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};
