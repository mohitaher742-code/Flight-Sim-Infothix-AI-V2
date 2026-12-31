import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { SimulatorView } from './components/SimulatorView';
import { DEFAULT_PRESET } from './data/airports';
import type { FlightScenario, LocationPreset } from './types/flight';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'simulator'>('home');
  const [selectedPreset, setSelectedPreset] = useState<LocationPreset>(DEFAULT_PRESET);
  const [selectedScenario, setSelectedScenario] = useState<FlightScenario>('takeoff');

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060b14]">
      {screen === 'home' ? (
        <HomeScreen
          selectedPreset={selectedPreset}
          selectedScenario={selectedScenario}
          onSelectPreset={setSelectedPreset}
          onSelectScenario={setSelectedScenario}
          onLaunch={() => setScreen('simulator')}
        />
      ) : (
        <SimulatorView
          initialPreset={selectedPreset}
          initialScenario={selectedScenario}
          onExitHome={() => setScreen('home')}
        />
      )}
    </div>
  );
}
