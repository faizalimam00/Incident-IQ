import React from 'react';
import { Calendar, Filter } from 'lucide-react';
import {
    FormControl, InputAdornment, MenuItem, Select,
} from '@mui/material';

const TIME_OPTIONS = [
    { label: 'Last 24 hours', value: 1 },
    { label: 'Last 7 days', value: 7 },
    { label: 'Last 30 days', value: 30 },
    { label: 'Last 90 days', value: 90 },
];

const STATUS_OPTIONS = [
    { label: 'All statuses', value: 'ALL' },
    { label: 'Triggered', value: 'TRIGGERED' },
    { label: 'Acknowledged', value: 'ACKNOWLEDGED' },
    { label: 'Resolved', value: 'RESOLVED' },
];

const DashboardFilters = ({ filters, setFilters }) => (
    <div className="flex flex-wrap items-center gap-2">
        <FormControl size="small" variant="outlined">
            <Select
                displayEmpty
                aria-label="Time range"
                value={filters.days}
                onChange={(e) => setFilters({ ...filters, days: parseInt(e.target.value, 10) })}
                startAdornment={(
                    <InputAdornment position="start">
                        <Calendar size={15} aria-hidden="true" />
                    </InputAdornment>
                )}
                sx={{
                    minWidth: 168,
                    height: 44,
                    bgcolor: 'rgba(255,255,255,.72)',
                    backdropFilter: 'blur(14px)',
                    fontSize: 13,
                    '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
                }}
            >
                {TIME_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                ))}
            </Select>
        </FormControl>

        <FormControl size="small" variant="outlined">
            <Select
                displayEmpty
                aria-label="Status filter"
                value={filters.status}
                onChange={(e) => setFilters({ ...filters, status: e.target.value })}
                startAdornment={(
                    <InputAdornment position="start">
                        <Filter size={15} aria-hidden="true" />
                    </InputAdornment>
                )}
                sx={{
                    minWidth: 158,
                    height: 44,
                    bgcolor: 'rgba(255,255,255,.72)',
                    backdropFilter: 'blur(14px)',
                    fontSize: 13,
                    '& .MuiOutlinedInput-notchedOutline': { borderColor: 'divider' },
                }}
            >
                {STATUS_OPTIONS.map((opt) => (
                    <MenuItem key={opt.value} value={opt.value}>{opt.label}</MenuItem>
                ))}
            </Select>
        </FormControl>
    </div>
);

export default DashboardFilters;
