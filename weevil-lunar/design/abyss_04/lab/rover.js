export const rover={
  "chassis_size_m": [
    0.62,
    0.4,
    0.16
  ],
  "hip_height_m": 0.3,
  "coxa_m": 0.12,
  "femur_m": 0.18,
  "tibia_m": 0.22,
  "foot_pivot_height_m": 0.055,
  "foot_radius_m": 0.08,
  "nominal_radial_reach_m": 0.24,
  "hips_xy_m": [
    [
      0.24,
      0.26
    ],
    [
      0,
      0.26
    ],
    [
      -0.24,
      0.26
    ],
    [
      -0.24,
      -0.26
    ],
    [
      0,
      -0.26
    ],
    [
      0.24,
      -0.26
    ]
  ],
  "leg_azimuth_deg": [
    60,
    90,
    120,
    -120,
    -90,
    -60
  ],
  "joint_limits_deg": [
    [
      -35,
      35
    ],
    [
      -30,
      80
    ],
    [
      25,
      140
    ]
  ],
  "screening": {
    "load_factor": 1.3,
    "normal_force_limit_n": 300.0,
    "friction_coefficient_assumption": 0.5,
    "support_margin_required_m": 0.04,
    "slope_limit_deg": 10.0,
    "step_length_m": 0.06,
    "step_height_m": 0.04,
    "foot_clearance_required_m": 0.02,
    "foot_cop_edge_reserve_m": 0.01,
    "phase_time_s": 5.0,
    "load_transfer_dwell_s": 0.5
  },
  "landing": {
    "damper_model": "ACE MC600EUM",
    "quantity": 4,
    "stroke_m": 0.025,
    "rated_energy_j": 136.0,
    "clearance_m": 0.07,
    "mass_each_kg": 0.27,
    "effective_mass_range_kg": [
      9.0,
      136.0
    ],
    "impact_velocity_range_m_s": [
      0.06,
      6.0
    ]
  }
};

export const guides={"id": "WEEVIL-COTS-1.2-G", "centers_mm": [[-270, -145], [-270, 145], [270, -145], [270, 145]], "shoe_size_mm": [65, 55, 10], "stem_z_mm": [80, 175], "sleeve_z_mm": [110, 205], "stem_outer_inner_mm": [30, 26], "sleeve_outer_inner_mm": [36, 32]};
