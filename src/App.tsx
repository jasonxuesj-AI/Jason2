/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useRef } from 'react';
import { GoogleGenAI } from '@google/genai';
import { Upload, Image as ImageIcon, Loader2, Wand2, AlertCircle } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

export default function App() {
  return <TryOnApp />;
}

function TryOnApp() {
  const [modelImage, setModelImage] = useState<{ url: string; base64: string; mimeType: string } | null>(null);
  const [clothingImage, setClothingImage] = useState<{ url: string; base64: string; mimeType: string } | null>(null);
  const [resultImage, setResultImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [loadingStep, setLoadingStep] = useState<string>("");
  const [error, setError] = useState<string | null>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, type: 'model' | 'clothing') => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = (reader.result as string).split(',')[1];
      const imageData = {
        url: URL.createObjectURL(file),
        base64: base64String,
        mimeType: file.type
      };
      if (type === 'model') setModelImage(imageData);
      else setClothingImage(imageData);
    };
    reader.readAsDataURL(file);
  };

  const handleGenerate = async () => {
    if (!modelImage || !clothingImage) return;

    setIsGenerating(true);
    setError(null);
    setResultImage(null);

    try {
      const ai = new GoogleGenAI({ apiKey: import.meta.env.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY });

      setLoadingStep("Analyzing images...");
      
      const [targetDescResponse, origDescResponse] = await Promise.all([
        ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: {
            parts: [
              { inlineData: { data: clothingImage.base64, mimeType: clothingImage.mimeType } },
              { text: "Describe the clothing in this image in extreme detail. Focus on the style, color, material, cut, neckline, sleeves, and pattern. Do not describe the person or background, only the garments." }
            ]
          }
        }),
        ai.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: {
            parts: [
              { inlineData: { data: modelImage.base64, mimeType: modelImage.mimeType } },
              { text: "Describe ALL layers of clothing the person in this image is currently wearing (e.g., jackets, coats, shirts, innerwear, pants, dresses). Be specific about colors and types of garments. Keep it concise but comprehensive." }
            ]
          }
        })
      ]);

      const targetClothing = targetDescResponse.text;
      const originalClothing = origDescResponse.text;

      setLoadingStep("Generating final try-on...");
      const prompt = `Edit the first image (the person) to wear the clothing from the second image.

Target Outfit: ${targetClothing}
Original Outfit to Remove: ${originalClothing}

CRITICAL EDITING INSTRUCTIONS:
1. COMPLETELY REMOVE the original outfit. Pay extreme attention to the arms!
2. You MUST remove the original sleeves on BOTH arms. Look closely at the arm holding the object/cup - the original sleeve there MUST be erased.
3. If the Target Outfit is sleeveless or has different sleeves, you must generate realistic bare skin for the arms. DO NOT leave the old sleeves.
4. MAKE THE PERSON 20% TALLER. Elongate their body and legs proportionally to increase their overall height by about 20%.
5. Keep the face, hands, objects held, and background exactly the same.`;

      const response = await ai.models.generateContent({
        model: 'gemini-2.5-flash-image',
        contents: {
          parts: [
            { inlineData: { data: modelImage.base64, mimeType: modelImage.mimeType } },
            { inlineData: { data: clothingImage.base64, mimeType: clothingImage.mimeType } },
            { text: prompt }
          ]
        },
        config: {
          imageConfig: {
            aspectRatio: "3:4"
          }
        }
      });

      let foundImage = false;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          setResultImage(`data:${part.inlineData.mimeType};base64,${part.inlineData.data}`);
          foundImage = true;
          break;
        }
      }

      if (!foundImage) {
        setError("No image was generated. Please try again.");
      }

    } catch (err: any) {
      console.error("Generation error:", err);
      const errorMessage = err.message || "An error occurred during generation.";
      if (errorMessage.includes("429") || errorMessage.includes("quota") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
        setError("The free daily quota for image generation has been reached. Please try again tomorrow.");
      } else {
        setError(errorMessage);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <header className="bg-white border-b border-stone-200 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-indigo-600 rounded-lg flex items-center justify-center">
              <Wand2 className="w-5 h-5 text-white" />
            </div>
            <h1 className="text-xl font-semibold tracking-tight">Alice's Outfit Try-on</h1>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          
          {/* Left Column: Inputs */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm">
              <h2 className="text-lg font-medium mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center text-sm font-bold">1</span>
                Upload Model
              </h2>
              <ImageUploader 
                image={modelImage?.url} 
                onUpload={(e) => handleImageUpload(e, 'model')} 
                label="Model Photo"
              />
            </div>

            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm">
              <h2 className="text-lg font-medium mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center text-sm font-bold">2</span>
                Upload Clothing
              </h2>
              <ImageUploader 
                image={clothingImage?.url} 
                onUpload={(e) => handleImageUpload(e, 'clothing')} 
                label="Clothing Item"
              />
            </div>

            <button
              onClick={handleGenerate}
              disabled={!modelImage || !clothingImage || isGenerating}
              className="w-full bg-indigo-600 hover:bg-indigo-700 disabled:bg-stone-200 disabled:text-stone-400 text-white font-medium py-4 px-4 rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  Generating Fit...
                </>
              ) : (
                <>
                  <Wand2 className="w-5 h-5" />
                  Generate Try-On
                </>
              )}
            </button>

            {error && (
              <motion.div 
                initial={{ opacity: 0, height: 0 }} 
                animate={{ opacity: 1, height: 'auto' }} 
                className="bg-red-50 text-red-700 p-4 rounded-xl flex items-start gap-3 text-sm"
              >
                <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                <p>{error}</p>
              </motion.div>
            )}
          </div>

          {/* Right Column: Result */}
          <div className="lg:col-span-7">
            <div className="bg-white p-6 rounded-2xl border border-stone-200 shadow-sm h-full flex flex-col">
              <h2 className="text-lg font-medium mb-4 flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-stone-100 text-stone-600 flex items-center justify-center text-sm font-bold">3</span>
                Result
              </h2>
              <div className="flex-1 bg-stone-50 rounded-xl border border-stone-200 overflow-hidden relative shadow-inner flex items-center justify-center min-h-[500px]">
                <AnimatePresence mode="wait">
                  {isGenerating ? (
                    <motion.div 
                      key="loading"
                      initial={{ opacity: 0 }} 
                      animate={{ opacity: 1 }} 
                      exit={{ opacity: 0 }}
                      className="absolute inset-0 flex flex-col items-center justify-center bg-stone-50/80 backdrop-blur-sm z-10"
                    >
                      <Loader2 className="w-10 h-10 animate-spin text-indigo-600 mb-4" />
                      <p className="text-stone-600 font-medium animate-pulse text-center px-4">{loadingStep || "Tailoring your outfit..."}</p>
                    </motion.div>
                  ) : resultImage ? (
                    <motion.img 
                      key="result"
                      initial={{ opacity: 0, scale: 0.95 }} 
                      animate={{ opacity: 1, scale: 1 }} 
                      src={resultImage} 
                      alt="Generated Try-On" 
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <motion.div 
                      key="empty"
                      initial={{ opacity: 0 }} 
                      animate={{ opacity: 1 }} 
                      className="text-center p-8"
                    >
                      <div className="w-16 h-16 bg-white shadow-sm rounded-full flex items-center justify-center mx-auto mb-4 border border-stone-100">
                        <ImageIcon className="w-8 h-8 text-stone-300" />
                      </div>
                      <p className="text-stone-500">Your generated outfit will appear here.</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}

function ImageUploader({ image, onUpload, label }: { image?: string, onUpload: (e: React.ChangeEvent<HTMLInputElement>) => void, label: string }) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div 
      onClick={() => fileInputRef.current?.click()}
      className={`relative group cursor-pointer rounded-xl border-2 border-dashed transition-all overflow-hidden aspect-square flex flex-col items-center justify-center p-6 text-center
        ${image ? 'border-transparent' : 'border-stone-300 hover:border-indigo-400 hover:bg-indigo-50/50 bg-stone-50'}`}
    >
      <input 
        type="file" 
        ref={fileInputRef} 
        onChange={onUpload} 
        accept="image/*" 
        className="hidden" 
      />
      
      {image ? (
        <>
          <img src={image} alt={label} className="absolute inset-0 w-full h-full object-cover" />
          <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
            <div className="bg-white/90 backdrop-blur-sm text-stone-900 px-4 py-2 rounded-full font-medium text-sm flex items-center gap-2 shadow-lg">
              <Upload className="w-4 h-4" />
              Change Photo
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="w-12 h-12 bg-white shadow-sm rounded-full flex items-center justify-center mb-3 group-hover:scale-110 transition-transform group-hover:bg-indigo-100 group-hover:text-indigo-600 border border-stone-100">
            <Upload className="w-6 h-6 text-stone-400 group-hover:text-indigo-600 transition-colors" />
          </div>
          <p className="font-medium text-stone-700 mb-1">Upload {label}</p>
          <p className="text-xs text-stone-500">Click or drag and drop</p>
        </>
      )}
    </div>
  );
}
