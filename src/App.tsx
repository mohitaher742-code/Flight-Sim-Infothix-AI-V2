import { useState } from 'react';
import { HomeScreen } from './components/HomeScreen';
import { SimulatorView } from './components/SimulatorView';
import { DEFAULT_AIRCRAFT, DEFAULT_PRESET } from './data/airports';
import { releaseLandscapeLock } from './hooks/useMobileLandscape';
import type {
  AircraftSpec,
  FlightScenario,
  LocationPreset,
  TimeOfDayMode,
} from './types/flight';

export default function App() {
  const [screen, setScreen] = useState<'home' | 'simulator'>('home');
  const [selectedAircraft, setSelectedAircraft] = useState<AircraftSpec>(DEFAULT_AIRCRAFT);
  const [selectedPreset, setSelectedPreset] = useState<LocationPreset>(DEFAULT_PRESET);
  const [selectedScenario, setSelectedScenario] = useState<FlightScenario>('takeoff');
  const [selectedTimeOfDay, setSelectedTimeOfDay] = useState<TimeOfDayMode>('day');

  return (
    <div className="relative w-full h-[100dvh] overflow-hidden bg-[#060b14]">
      {screen === 'home' ? (
        <HomeScreen
          selectedAircraft={selectedAircraft}
          selectedPreset={selectedPreset}
          selectedScenario={selectedScenario}
          selectedTimeOfDay={selectedTimeOfDay}
          onSelectAircraft={setSelectedAircraft}
          onSelectPreset={setSelectedPreset}
          onSelectScenario={setSelectedScenario}
          onSelectTimeOfDay={setSelectedTimeOfDay}
          onLaunch={() => setScreen('simulator')}
        />
      ) : (
        <SimulatorView
          initialAircraft={selectedAircraft}
          initialPreset={selectedPreset}
          initialScenario={selectedScenario}
          initialTimeOfDay={selectedTimeOfDay}
          onAircraftChange={setSelectedAircraft}
          onTimeOfDayChange={setSelectedTimeOfDay}
          onExitHome={() => {
            releaseLandscapeLock();
            setScreen('home');
          }}
        />
      )}
    </div>
  );
}
