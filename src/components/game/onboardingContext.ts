"use client";
import { createContext, useContext } from "react";

/** Lets any screen (e.g. the FAQ) replay the intro. Provided by GameApp's OnboardingHost. */
export const OnboardingContext = createContext<{ replay: () => void }>({ replay: () => {} });
export const useOnboarding = () => useContext(OnboardingContext);
