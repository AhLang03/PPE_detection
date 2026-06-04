// frontend/src/components/detection/ImageUploader.tsx
import React, { useCallback, useState } from 'react';
import { useDropzone } from 'react-dropzone';
import { Upload, Image, X, AlertCircle } from 'lucide-react';

interface ImageUploaderProps {
  onImageSelect: (file: File) => void;
  onImageRemove?: () => void;
  selectedImage?: File | null;
  previewUrl?: string | null;
  accept?: string;
  maxSize?: number;
  className?: string;
}

const ImageUploader: React.FC<ImageUploaderProps> = ({
  onImageSelect,
  onImageRemove,
  selectedImage,
  previewUrl,
  accept: _accept = 'image/jpeg,image/png,image/jpg',
  maxSize = 10 * 1024 * 1024, // 10MB
  className = ''
}) => {
  const [error, setError] = useState<string | null>(null);

  const onDrop = useCallback((acceptedFiles: File[], rejectedFiles: any[]) => {
    setError(null);

    if (rejectedFiles.length > 0) {
      const rejection = rejectedFiles[0];
      if (rejection.errors[0].code === 'file-too-large') {
        setError(`File is too large. Max size: ${maxSize / (1024 * 1024)}MB`);
      } else if (rejection.errors[0].code === 'file-invalid-type') {
        setError('Invalid file type. Please upload an image (JPEG, PNG)');
      } else {
        setError(rejection.errors[0].message);
      }
      return;
    }

    if (acceptedFiles.length > 0) {
      onImageSelect(acceptedFiles[0]);
    }
  }, [onImageSelect, maxSize]);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: {
      'image/*': ['.jpeg', '.jpg', '.png']
    },
    maxSize,
    multiple: false
  });

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const handleRemove = () => {
    setError(null);
    if (onImageRemove) {
      onImageRemove();
    }
  };

  if (selectedImage && previewUrl) {
    return (
      <div className={`bg-white rounded-xl shadow-lg overflow-hidden ${className}`}>
        <div className="relative">
          <img
            src={previewUrl}
            alt="Preview"
            className="w-full h-auto"
          />
          <button
            onClick={handleRemove}
            className="absolute top-2 right-2 p-1 bg-red-600 text-white rounded-full hover:bg-red-700 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-3 bg-gray-50 border-t flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Image className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-medium text-gray-700 truncate max-w-[200px]">
              {selectedImage.name}
            </span>
          </div>
          <span className="text-xs text-gray-500">
            {formatFileSize(selectedImage.size)}
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <div
        {...getRootProps()}
        className={`border-3 border-dashed rounded-xl p-8 text-center cursor-pointer transition ${
          isDragActive
            ? 'border-blue-500 bg-blue-50'
            : 'border-gray-300 hover:border-blue-400 hover:bg-gray-50'
        }`}
      >
        <input {...getInputProps()} />
        <Upload className="w-12 h-12 mx-auto mb-3 text-gray-400" />
        <p className="text-gray-700 mb-1">
          {isDragActive
            ? 'Drop the image here...'
            : 'Drag & drop an image, or click to select'}
        </p>
        <p className="text-sm text-gray-500">
          Supports: JPEG, PNG (Max: {maxSize / (1024 * 1024)}MB)
        </p>
      </div>

      {error && (
        <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start space-x-2">
          <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <p className="text-sm text-red-600">{error}</p>
        </div>
      )}
    </div>
  );
};

export default ImageUploader;