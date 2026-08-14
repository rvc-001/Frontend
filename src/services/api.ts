import axios from 'axios';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export const api = axios.create({
  baseURL: API_BASE_URL,
});

export const getBuckets = async () => {
  const response = await api.get('/upload/buckets');
  return response.data.buckets;
};

export const getGallery = async (bucket?: string | null, pageToken?: string) => {
  const params: any = {};
  if (bucket && bucket !== 'all') params.bucket = bucket;
  if (pageToken) params.continuation_token = pageToken;
  const response = await api.get('/gallery/', { params });
  return response.data;
};

export const getPresignedUrl = async (filename: string, contentType: string, bucket?: string) => {
  const payload: any = {
    filename,
    content_type: contentType,
  };
  if (bucket && bucket !== 'all') payload.bucket = bucket;
  const response = await api.post('/upload/presigned-url', payload);
  return response.data; // { url, key, bucket }
};

export const getReplaceUrl = async (bucket: string, originalKey: string, filename: string, contentType: string) => {
  const response = await api.post('/upload/replace-url', {
    bucket,
    original_key: originalKey,
    filename,
    content_type: contentType,
  });
  return response.data; // { url, temp_key, original_key }
};

export const confirmReplace = async (bucket: string, originalKey: string, tempKey: string) => {
  const response = await api.post('/upload/confirm-replace', {
    bucket,
    original_key: originalKey,
    temp_key: tempKey,
  });
  return response.data;
};

export const deleteItem = async (bucket: string, objectKey: string) => {
  const response = await api.delete('/upload/', {
    params: { bucket, object_key: objectKey }
  });
  return response.data;
};

export const getMetadata = async (bucket: string, key: string) => {
  const response = await api.get('/upload/metadata', {
    params: { bucket, key }
  });
  return response.data; // { alt_text, tags, expiry_date }
};

export const updateMetadata = async (bucket: string, key: string, altText: string, tags: string, expiryDate: string, url: string = '') => {
  const response = await api.post('/upload/metadata', {
    bucket,
    key,
    alt_text: altText,
    tags,
    expiry_date: expiryDate,
    url
  });
  return response.data;
};

export const uploadToS3 = async (url: string, file: File, onProgress?: (progress: number) => void): Promise<void> => {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('Content-Type', file.type);
    
    if (onProgress) {
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) {
          const percent = Math.round((event.loaded * 100) / event.total);
          onProgress(percent);
        }
      };
    }
    
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
      } else {
        reject(new Error(`Upload failed with status ${xhr.status}`));
      }
    };
    
    xhr.onerror = () => reject(new Error('Network error during upload'));
    xhr.send(file);
  });
};
