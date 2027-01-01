import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { SimulatorView } from './components/SimulatorView';
import { DEFAULT_AIRCRAFT, DEFAULT_PRESET } from './data/airports';
import type { AircraftSpec, FlightScenario, LocationPreset } from './types/flight';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'simulator'>('home');
  const [selectedAircraft, setSelectedAircraft] = useState<AircraftSpec>(DEFAULT_AIRCRAFT);
  const [selectedPreset, setSelectedPreset] = useState<LocationPreset>(DEFAULT_PRESET);
  const [selectedScenario, setSelectedScenario] = useState<FlightScenario>('takeoff');

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#060b14]">
      {screen === 'home' ? (
        <HomeScreen
          selectedAircraft={selectedAircraft}
          selectedPreset={selectedPreset}
          selectedScenario={selectedScenario}
          onSelectAircraft={setSelectedAircraft}
          onSelectPreset={setSelectedPreset}
          onSelectScenario={setSelectedScenario}
          onLaunch={() => setScreen('simulator')}
        />
      ) : (
        <SimulatorView
          initialAircraft={selectedAircraft}
          initialPreset={selectedPreset}
          initialScenario={selectedScenario}
          onAircraftChange={setSelectedAircraft}
          onExitHome={() => setScreen('home')}
        />
      )}
    </div>
  );
}
